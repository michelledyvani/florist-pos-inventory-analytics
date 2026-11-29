import { Router } from 'express';
import { z } from 'zod';
import { query, tx } from '../lib/db.js';
import { validate, dateStr, pay, today } from '../lib/validate.js';
import { claimKey, saveResponse } from '../lib/idempotency.js';
import { conflict, badRequest } from '../lib/errors.js';
import { requireRole } from '../lib/auth.js';

const r = Router();
export const EXPENSE_CATEGORIES = ['Gaji Karyawan', 'Sewa Tempat', 'Listrik & Air', 'Internet & Telepon', 'Iklan & Promosi', 'Transportasi Operasional', 'Ongkos Kirim Pembelian', 'Biaya Langsung Jasa Dekorasi', 'Biaya Operasional Sewa', 'Dana Isi Buket Uang', 'Biaya Lain-lain'];
export const INCOME_CATEGORIES = ['Jasa Dekorasi', 'Sewa Perlengkapan Acara', 'Penjualan Lainnya'];
// Pembatalan nota dibalik di buku kas dan DIKURANGKAN dari pemasukan (bukan dihitung sebagai pengeluaran).
export const REV = `(entry_type='Expense' AND category='Pembatalan Nota')`;

export async function summary(from, to) {
  const w = ['1=1'], p = [];
  if (from) { p.push(from); w.push(`entry_date >= $${p.length}`); } if (to) { p.push(to); w.push(`entry_date <= $${p.length}`); }
  const t = (await query(`SELECT
      COALESCE(sum(amount) FILTER (WHERE entry_type='Income'),0) - COALESCE(sum(amount) FILTER (WHERE ${REV}),0) AS income,
      COALESCE(sum(amount) FILTER (WHERE entry_type='Expense' AND NOT ${REV}),0) AS expense
    FROM cash_entries WHERE ${w.join(' AND ')}`, p)).rows[0];
  const bal = (await query(`SELECT COALESCE(sum(CASE WHEN entry_type='Expense' THEN -amount ELSE amount END),0) AS balance FROM cash_entries ${to ? 'WHERE entry_date <= $1' : ''}`, to ? [to] : [])).rows[0].balance;
  const byCat = (await query(`SELECT category, entry_type, sum(amount) AS amount, count(*) AS n FROM cash_entries WHERE ${w.join(' AND ')} AND entry_type <> 'Initial Capital' AND NOT ${REV} GROUP BY 1,2 ORDER BY 3 DESC`, p)).rows;
  const monthly = (await query(`SELECT to_char(entry_date,'YYYY-MM') AS month,
      COALESCE(sum(amount) FILTER (WHERE entry_type='Income'),0) - COALESCE(sum(amount) FILTER (WHERE ${REV}),0) AS income,
      COALESCE(sum(amount) FILTER (WHERE entry_type='Expense' AND NOT ${REV}),0) AS expense
    FROM cash_entries WHERE ${w.join(' AND ')} GROUP BY 1 ORDER BY 1`, p)).rows;
  return { income: t.income, expense: t.expense, profit: t.income - t.expense, balance: bal, byCategory: byCat, monthly };
}

r.get('/summary', validate(z.object({ from: dateStr.optional(), to: dateStr.optional() }), 'query'), async (req, res) => res.json({ data: await summary(req.valid.query.from, req.valid.query.to) }));
r.get('/categories', (_q, res) => res.json({ expense: EXPENSE_CATEGORIES, income: INCOME_CATEGORIES }));
r.get('/entries', validate(z.object({ from: dateStr.optional(), to: dateStr.optional(), type: z.enum(['Income', 'Expense', 'Initial Capital']).optional(), category: z.string().max(60).optional(), page: z.coerce.number().int().min(1).default(1), size: z.coerce.number().int().min(1).max(100).default(30) }), 'query'), async (req, res) => {
  const q = req.valid.query, w = ['1=1'], p = [];
  for (const [k, col, op] of [['from', 'entry_date', '>='], ['to', 'entry_date', '<='], ['type', 'entry_type', '='], ['category', 'category', '=']]) if (q[k]) { p.push(q[k]); w.push(`${col} ${op} $${p.length}`); }
  const total = (await query(`SELECT count(*) FROM cash_entries WHERE ${w.join(' AND ')}`, p)).rows[0].count;
  const { rows } = await query(`SELECT * FROM cash_entries WHERE ${w.join(' AND ')} ORDER BY entry_date DESC, id DESC LIMIT ${q.size} OFFSET ${(q.page - 1) * q.size}`, p);
  res.json({ data: rows, total, page: q.page, size: q.size });
});
const entry = z.object({ date: dateStr.optional(), category: z.string(), amount: z.number().int().positive().max(1e11), payment_method: pay, description: z.string().max(200).optional() });
async function addEntry(req, res, type, allowed) {
  const b = req.valid.body, date = b.date || today();
  if (!allowed.includes(b.category)) throw badRequest('Kategori tidak dikenal', { allowed });
  if (date > today()) throw badRequest('Tanggal tidak boleh di masa depan');
  const out = await tx(async (c) => {
    const key = await claimKey(c, req, `POST /finance/${type.toLowerCase()}`);
    const row = (await c.query(`INSERT INTO cash_entries(entry_date,entry_type,category,amount,payment_method,description,created_by) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id,entry_date,entry_type,category,amount`, [date, type, b.category, b.amount, b.payment_method, b.description || null, req.user.id])).rows[0];
    await saveResponse(c, req, key, row); return row;
  });
  res.status(201).json({ data: out });
}
r.post('/expenses', requireRole('owner'), validate(entry), (req, res) => addEntry(req, res, 'Expense', EXPENSE_CATEGORIES));
r.post('/incomes', requireRole('owner'), validate(entry), (req, res) => addEntry(req, res, 'Income', INCOME_CATEGORIES));
r.post('/capital', requireRole('owner'), validate(z.object({ date: dateStr.optional(), amount: z.number().int().positive().max(1e11), payment_method: pay.default('Transfer Bank') })), async (req, res) => {
  const out = await tx(async (c) => {
    await c.query('LOCK TABLE cash_entries IN SHARE ROW EXCLUSIVE MODE');
    if ((await c.query(`SELECT 1 FROM cash_entries WHERE entry_type='Initial Capital'`)).rowCount) throw conflict('CAPITAL_EXISTS', 'Modal awal sudah dicatat');
    const b = req.valid.body;
    return (await c.query(`INSERT INTO cash_entries(entry_date,entry_type,category,amount,payment_method,description,created_by) VALUES ($1,'Initial Capital','Modal Awal',$2,$3,'Modal awal usaha',$4) RETURNING id,amount`, [b.date || today(), b.amount, b.payment_method, req.user.id])).rows[0];
  });
  res.status(201).json({ data: out });
});
export default r;
