import { Router } from 'express';
import { z } from 'zod';
import { query, tx } from '../lib/db.js';
import { validate, dateStr, pay, intId, today } from '../lib/validate.js';
import { requireRole } from '../lib/auth.js';
import { claimKey, saveResponse } from '../lib/idempotency.js';
import { lockItems, moveStock, SALE_CATEGORY } from '../lib/inventory.js';
import { badRequest, notFound, conflict } from '../lib/errors.js';

const r = Router();
const body = z.object({
  date: dateStr.optional(), channel: z.enum(['POS', 'Online']).default('POS'), payment_method: pay, discount: z.number().int().min(0).max(1e10).default(0), note: z.string().max(200).optional(),
  items: z.array(z.object({ item_id: intId, qty: z.number().int().positive().max(10000), unit_price: z.number().int().min(0).max(1e10).optional() })).min(1).max(50),
});

/** Buat nota: stok, riwayat stok, dan buku kas ditulis dalam SATU transaksi database. */
r.post('/', validate(body), async (req, res) => {
  const b = req.valid.body, date = b.date || today();
  if (b.date && (b.date > today() || b.date < new Date(Date.now() - 31 * 86400e3).toISOString().slice(0, 10))) throw badRequest('Tanggal nota maksimal 31 hari ke belakang dan tidak boleh di masa depan');
  const out = await tx(async (c) => {
    const key = await claimKey(c, req, 'POST /sales');
    const ids = b.items.map((x) => x.item_id);
    const comps = await c.query('SELECT item_id, component_id, qty FROM item_components WHERE item_id = ANY($1::int[])', [ids]);
    const items = await lockItems(c, [...ids, ...comps.rows.map((x) => x.component_id)]);
    const need = new Map(); // item_id -> total pengurangan stok
    let gross = 0; const lines = []; const groupTotals = new Map();
    for (const l of b.items) {
      const it = items.get(l.item_id);
      if (!it || !it.active) throw notFound(`Item #${l.item_id} tidak ditemukan atau nonaktif`);
      if (it.kind === 'material') throw badRequest(`${it.name} adalah bahan, tidak dijual langsung`);
      const price = l.unit_price ?? (b.channel === 'POS' ? it.sell_price_pos : it.sell_price_online);
      if (price <= 0) throw badRequest(`Harga ${it.name} belum diisi`);
      gross += price * l.qty; lines.push({ ...l, unit_price: price, item: it });
      groupTotals.set(it.group_name, (groupTotals.get(it.group_name) || 0) + price * l.qty);
      if (it.track_inventory) need.set(it.id, (need.get(it.id) || 0) + l.qty);
      for (const k of comps.rows.filter((x) => x.item_id === it.id)) need.set(k.component_id, (need.get(k.component_id) || 0) + k.qty * l.qty);
    }
    if (b.discount > gross) throw badRequest('Diskon melebihi total belanja');
    const total = gross - b.discount;
    const short = [...need].filter(([id, q]) => items.get(id).stock < q).map(([id, q]) => ({ sku: items.get(id).sku, name: items.get(id).name, stock: items.get(id).stock, needed: q }));
    if (short.length) throw conflict('INSUFFICIENT_STOCK', 'Stok tidak cukup untuk: ' + short.map((s) => s.name).join(', '), short);
    const seq = (await c.query("SELECT nextval('invoice_seq') AS n")).rows[0].n;
    const inv = `INV-${date.replaceAll('-', '')}-${String(seq).padStart(5, '0')}`;
    const s = (await c.query(
      `INSERT INTO sales(invoice_no,sale_date,channel,payment_method,discount,total,customer_note,created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [inv, date, b.channel, b.payment_method, b.discount, total, b.note || null, req.user.id])).rows[0];
    for (const l of lines) await c.query('INSERT INTO sale_items(sale_id,item_id,qty,unit_price) VALUES ($1,$2,$3,$4)', [s.id, l.item_id, l.qty, l.unit_price]);
    for (const [id, q] of need) await moveStock(c, { item: items.get(id), delta: -q, type: 'Stock Out', source: items.get(id).kind === 'material' ? 'Pemakaian Produksi' : 'Penjualan', reference: inv, date, userId: req.user.id });
    if (total > 0) {
      const top = [...groupTotals].sort((a, z) => z[1] - a[1])[0][0];
      await c.query(`INSERT INTO cash_entries(entry_date,entry_type,category,amount,payment_method,reference,description,created_by) VALUES ($1,'Income',$2,$3,$4,$5,$6,$7)`,
        [date, SALE_CATEGORY[top] || 'Penjualan Lainnya', total, b.payment_method, inv, `Penjualan ${b.channel}`, req.user.id]);
    }
    const resp = { id: s.id, invoice_no: inv, total, discount: b.discount, status: s.status };
    await saveResponse(c, req, key, resp);
    return resp;
  });
  res.status(201).json({ data: out });
});

r.get('/', validate(z.object({ from: dateStr.optional(), to: dateStr.optional(), status: z.enum(['Completed', 'Cancelled', 'Refunded']).optional(), channel: z.enum(['POS', 'Online']).optional(), page: z.coerce.number().int().min(1).default(1), size: z.coerce.number().int().min(1).max(100).default(20) }), 'query'), async (req, res) => {
  const q = req.valid.query, w = ['1=1'], p = [];
  for (const [k, col, op] of [['from', 'sale_date', '>='], ['to', 'sale_date', '<='], ['status', 'status', '='], ['channel', 'channel', '=']]) if (q[k]) { p.push(q[k]); w.push(`${col} ${op} $${p.length}`); }
  const total = (await query(`SELECT count(*) FROM sales WHERE ${w.join(' AND ')}`, p)).rows[0].count;
  const { rows } = await query(`SELECT s.*, u.name AS cashier, (SELECT sum(qty) FROM sale_items WHERE sale_id=s.id) AS qty FROM sales s LEFT JOIN users u ON u.id=s.created_by WHERE ${w.join(' AND ')} ORDER BY sale_date DESC, s.id DESC LIMIT ${q.size} OFFSET ${(q.page - 1) * q.size}`, p);
  res.json({ data: rows, total, page: q.page, size: q.size });
});
r.get('/:id', async (req, res) => {
  const id = intId.parse(req.params.id), s = (await query('SELECT * FROM sales WHERE id=$1', [id])).rows[0];
  if (!s) throw notFound('Nota tidak ditemukan');
  const items = (await query('SELECT si.*, i.sku, i.name, i.variant FROM sale_items si JOIN items i ON i.id=si.item_id WHERE sale_id=$1 ORDER BY si.id', [id])).rows;
  res.json({ data: { ...s, items } });
});

/** Batalkan (stok kembali, kas dibalik) atau refund (uang kembali, stok tidak kembali). Hanya Owner. */
r.post('/:id/void', requireRole('owner'), validate(z.object({ type: z.enum(['cancel', 'refund']), reason: z.string().min(3).max(200) })), async (req, res) => {
  const id = intId.parse(req.params.id), { type, reason } = req.valid.body;
  const out = await tx(async (c) => {
    const s = (await c.query('SELECT * FROM sales WHERE id=$1 FOR UPDATE', [id])).rows[0];
    if (!s) throw notFound('Nota tidak ditemukan');
    if (s.status !== 'Completed') throw conflict('ALREADY_VOIDED', `Nota sudah berstatus ${s.status}`);
    const date = today();
    const inc = (await c.query(`SELECT * FROM cash_entries WHERE reference=$1 AND entry_type='Income' AND reverses_id IS NULL`, [s.invoice_no])).rows[0];
    if (type === 'cancel') {
      const mv = (await c.query(`SELECT * FROM stock_movements WHERE reference=$1 AND movement_type='Stock Out' ORDER BY id`, [s.invoice_no])).rows;
      const items = await lockItems(c, mv.map((m) => m.item_id));
      for (const m of mv) await moveStock(c, { item: items.get(m.item_id), delta: -m.qty, type: 'Stock In', source: 'Pembatalan Nota', reference: s.invoice_no, note: reason, date, userId: req.user.id });
    }
    if (inc) await c.query(`INSERT INTO cash_entries(entry_date,entry_type,category,amount,payment_method,reference,description,reverses_id,created_by) VALUES ($1,'Expense',$2,$3,$4,$5,$6,$7,$8)`,
      [date, type === 'cancel' ? 'Pembatalan Nota' : 'Refund Pelanggan', inc.amount, inc.payment_method, s.invoice_no, reason, inc.id, req.user.id]);
    await c.query('UPDATE sales SET status=$2, status_reason=$3 WHERE id=$1', [id, type === 'cancel' ? 'Cancelled' : 'Refunded', reason]);
    return { id, invoice_no: s.invoice_no, status: type === 'cancel' ? 'Cancelled' : 'Refunded' };
  });
  res.json({ data: out });
});
export default r;
