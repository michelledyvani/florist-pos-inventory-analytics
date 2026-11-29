import { Router } from 'express';
import { z } from 'zod';
import { query, tx } from '../lib/db.js';
import { validate, dateStr, intId, today } from '../lib/validate.js';
import { claimKey, saveResponse } from '../lib/idempotency.js';
import { lockItems, moveStock } from '../lib/inventory.js';
import { notFound, badRequest } from '../lib/errors.js';

const r = Router();
r.get('/movements', validate(z.object({ item_id: intId.optional(), source: z.string().max(40).optional(), from: dateStr.optional(), to: dateStr.optional(), page: z.coerce.number().int().min(1).default(1), size: z.coerce.number().int().min(1).max(100).default(30) }), 'query'), async (req, res) => {
  const q = req.valid.query, w = ['1=1'], p = [];
  for (const [k, col, op] of [['item_id', 'm.item_id', '='], ['source', 'm.source', '='], ['from', 'm.move_date', '>='], ['to', 'm.move_date', '<=']]) if (q[k]) { p.push(q[k]); w.push(`${col} ${op} $${p.length}`); }
  const total = (await query(`SELECT count(*) FROM stock_movements m WHERE ${w.join(' AND ')}`, p)).rows[0].count;
  const { rows } = await query(`SELECT m.*, i.sku, i.name, i.unit FROM stock_movements m JOIN items i ON i.id=m.item_id WHERE ${w.join(' AND ')} ORDER BY m.move_date DESC, m.id DESC LIMIT ${q.size} OFFSET ${(q.page - 1) * q.size}`, p);
  res.json({ data: rows, total, page: q.page, size: q.size });
});
/** Penyesuaian manual: susut/rusak (kurangi), pemakaian produksi (kurangi), atau stok opname (set ke angka hitung fisik). */
const adj = z.object({ item_id: intId, kind: z.enum(['susut', 'pemakaian', 'opname']), qty: z.number().int().min(0).max(100000), note: z.string().min(3).max(200), date: dateStr.optional() });
r.post('/adjustments', validate(adj), async (req, res) => {
  const b = req.valid.body, date = b.date || today();
  const out = await tx(async (c) => {
    const key = await claimKey(c, req, 'POST /stock/adjustments');
    const it = (await lockItems(c, [b.item_id])).get(b.item_id);
    if (!it || !it.track_inventory) throw notFound('Item tidak ditemukan atau stok tidak dilacak');
    let delta, source, type;
    if (b.kind === 'opname') { delta = b.qty - it.stock; source = 'Stok Opname'; type = 'Adjustment'; }
    else { if (b.qty <= 0) throw badRequest('Jumlah harus lebih dari 0'); delta = -b.qty; source = b.kind === 'susut' ? 'Susut/Rusak' : 'Pemakaian Produksi'; type = b.kind === 'susut' ? 'Adjustment' : 'Stock Out'; }
    if (delta === 0) throw badRequest('Stok fisik sama dengan stok sistem, tidak ada yang disesuaikan');
    await moveStock(c, { item: it, delta, type, source, reference: null, note: b.note, date, userId: req.user.id });
    const resp = { item_id: it.id, sku: it.sku, delta, stock_after: it.stock };
    await saveResponse(c, req, key, resp);
    return resp;
  });
  res.status(201).json({ data: out });
});
export default r;
