import { Router } from 'express';
import { z } from 'zod';
import { query, tx } from '../lib/db.js';
import { validate, dateStr, pay, intId, today } from '../lib/validate.js';
import { claimKey, saveResponse } from '../lib/idempotency.js';
import { lockItems, moveStock } from '../lib/inventory.js';
import { badRequest, notFound } from '../lib/errors.js';

const r = Router();
const body = z.object({
  date: dateStr.optional(), supplier: z.string().max(100).optional(), payment_method: pay,
  items: z.array(z.object({ item_id: intId, qty: z.number().int().positive().max(100000), unit_cost: z.number().int().min(0).max(1e10) })).min(1).max(50),
});
r.post('/', validate(body), async (req, res) => {
  const b = req.valid.body, date = b.date || today();
  if (date > today()) throw badRequest('Tanggal pembelian tidak boleh di masa depan');
  const out = await tx(async (c) => {
    const key = await claimKey(c, req, 'POST /purchases');
    const items = await lockItems(c, b.items.map((x) => x.item_id));
    let total = 0, allMaterial = true;
    for (const l of b.items) {
      const it = items.get(l.item_id);
      if (!it || !it.active) throw notFound(`Item #${l.item_id} tidak ditemukan`);
      if (!it.track_inventory) throw badRequest(`${it.name} tidak dilacak stoknya, tidak bisa dibeli lewat menu ini`);
      total += l.qty * l.unit_cost; if (it.kind !== 'material') allMaterial = false;
    }
    const seq = (await c.query("SELECT nextval('po_seq') AS n")).rows[0].n, po = `PO-${date.replaceAll('-', '')}-${String(seq).padStart(4, '0')}`;
    const p = (await c.query('INSERT INTO purchases(po_no,purchase_date,supplier,payment_method,total,created_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id', [po, date, b.supplier || null, b.payment_method, total, req.user.id])).rows[0];
    for (const l of b.items) {
      await c.query('INSERT INTO purchase_items(purchase_id,item_id,qty,unit_cost) VALUES ($1,$2,$3,$4)', [p.id, l.item_id, l.qty, l.unit_cost]);
      await moveStock(c, { item: items.get(l.item_id), delta: l.qty, type: 'Stock In', source: 'Pembelian', reference: po, date, userId: req.user.id });
      await c.query('UPDATE items SET buy_price=$2 WHERE id=$1', [l.item_id, l.unit_cost]); // harga beli terakhir
    }
    if (total > 0) await c.query(`INSERT INTO cash_entries(entry_date,entry_type,category,amount,payment_method,reference,description,created_by) VALUES ($1,'Expense',$2,$3,$4,$5,$6,$7)`,
      [date, allMaterial ? 'Pembelian Bahan Baku' : 'Pembelian Barang Dagang', total, b.payment_method, po, b.supplier ? `Pembelian dari ${b.supplier}` : 'Pembelian stok', req.user.id]);
    const resp = { id: p.id, po_no: po, total };
    await saveResponse(c, req, key, resp);
    return resp;
  });
  res.status(201).json({ data: out });
});
r.get('/', validate(z.object({ from: dateStr.optional(), to: dateStr.optional(), page: z.coerce.number().int().min(1).default(1) }), 'query'), async (req, res) => {
  const q = req.valid.query, w = ['1=1'], p = [];
  if (q.from) { p.push(q.from); w.push(`purchase_date >= $${p.length}`); } if (q.to) { p.push(q.to); w.push(`purchase_date <= $${p.length}`); }
  const { rows } = await query(`SELECT p.*, (SELECT sum(qty) FROM purchase_items WHERE purchase_id=p.id) AS qty, (SELECT count(*) FROM purchase_items WHERE purchase_id=p.id) AS lines FROM purchases p WHERE ${w.join(' AND ')} ORDER BY purchase_date DESC, id DESC LIMIT 20 OFFSET ${(q.page - 1) * 20}`, p);
  res.json({ data: rows });
});
r.get('/:id', async (req, res) => {
  const id = intId.parse(req.params.id), p = (await query('SELECT * FROM purchases WHERE id=$1', [id])).rows[0];
  if (!p) throw notFound('Pembelian tidak ditemukan');
  res.json({ data: { ...p, items: (await query('SELECT pi.*, i.sku, i.name FROM purchase_items pi JOIN items i ON i.id=pi.item_id WHERE purchase_id=$1', [id])).rows } });
});
export default r;
