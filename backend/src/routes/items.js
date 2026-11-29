import { Router } from 'express';
import { z } from 'zod';
import { query, tx } from '../lib/db.js';
import { validate, intId } from '../lib/validate.js';
import { requireRole } from '../lib/auth.js';
import { notFound, conflict } from '../lib/errors.js';
import { stockStatus } from '../lib/inventory.js';

const r = Router();
const money = z.number().int().min(0).max(1e10);
const base = z.object({
  sku: z.string().min(2).max(30).regex(/^[A-Za-z0-9-]+$/, 'hanya huruf, angka, strip'), name: z.string().min(2).max(100), variant: z.string().max(80).default(''),
  group_name: z.string().min(2).max(50), kind: z.enum(['product', 'material', 'service']), unit: z.string().min(1).max(20).default('pcs'),
  buy_price: money.default(0), sell_price_pos: money.default(0), sell_price_online: money.default(0), track_inventory: z.boolean().default(false), min_stock: z.number().int().min(0).default(0),
  opening_stock: z.number().int().min(0).default(0),
});
const withStatus = (x) => ({ ...x, status: stockStatus(x) });

r.get('/', validate(z.object({ q: z.string().max(60).optional(), kind: z.enum(['product', 'material', 'service']).optional(), status: z.enum(['HABIS', 'MENIPIS', 'AMAN']).optional(), active: z.enum(['true', 'false']).default('true'), tracked: z.enum(['true']).optional() }), 'query'), async (req, res) => {
  const { q, kind, status, active, tracked } = req.valid.query;
  const w = ['active = $1'], p = [active === 'true'];
  if (q) { p.push(`%${q}%`); w.push(`(name ILIKE $${p.length} OR sku ILIKE $${p.length} OR variant ILIKE $${p.length})`); }
  if (kind) { p.push(kind); w.push(`kind = $${p.length}`); }
  if (tracked) w.push('track_inventory');
  const { rows } = await query(`SELECT * FROM items WHERE ${w.join(' AND ')} ORDER BY group_name, name, variant`, p);
  const data = rows.map(withStatus).filter((x) => !status || x.status === status);
  res.json({ data, total: data.length });
});
r.get('/:id', async (req, res) => {
  const id = intId.parse(req.params.id), { rows } = await query('SELECT * FROM items WHERE id=$1', [id]);
  if (!rows[0]) throw notFound('Item tidak ditemukan');
  const comps = await query('SELECT c.component_id, i.sku, i.name, i.unit, c.qty FROM item_components c JOIN items i ON i.id=c.component_id WHERE c.item_id=$1 ORDER BY i.name', [id]);
  res.json({ data: { ...withStatus(rows[0]), components: comps.rows } });
});
r.post('/', requireRole('owner', 'admin'), validate(base), async (req, res) => {
  const b = req.valid.body;
  if (b.kind === 'service' && b.track_inventory) throw conflict('INVALID_ITEM', 'Jasa tidak punya stok');
  try {
    const out = await tx(async (c) => {
      const { rows } = await c.query(
        `INSERT INTO items(sku,name,variant,group_name,kind,unit,buy_price,sell_price_pos,sell_price_online,track_inventory,stock,min_stock) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,0,$11) RETURNING *`,
        [b.sku.toUpperCase(), b.name, b.variant, b.group_name, b.kind, b.unit, b.buy_price, b.sell_price_pos, b.sell_price_online, b.track_inventory, b.min_stock]);
      const it = rows[0];
      if (b.track_inventory && b.opening_stock > 0) {
        await c.query('UPDATE items SET stock=$2 WHERE id=$1', [it.id, b.opening_stock]);
        await c.query(`INSERT INTO stock_movements(item_id,move_date,movement_type,source,qty,stock_before,stock_after,reference,note,created_by) VALUES ($1,CURRENT_DATE,'Adjustment','Stok Awal',$2,0,$2,NULL,'Stok awal saat item dibuat',$3)`, [it.id, b.opening_stock, req.user.id]);
        it.stock = b.opening_stock;
      }
      return it;
    });
    res.status(201).json({ data: withStatus(out) });
  } catch (e) { if (e.code === '23505') throw conflict('SKU_EXISTS', 'SKU sudah dipakai'); throw e; }
});
r.patch('/:id', requireRole('owner', 'admin'), validate(base.omit({ sku: true, kind: true, track_inventory: true, opening_stock: true }).partial().extend({ active: z.boolean().optional() })), async (req, res) => {
  const id = intId.parse(req.params.id), b = req.valid.body;
  if (req.user.role !== 'owner' && ('buy_price' in b || 'sell_price_pos' in b || 'sell_price_online' in b)) throw conflict('PRICE_OWNER_ONLY', 'Harga hanya bisa diubah Owner');
  const keys = Object.keys(b); if (!keys.length) throw notFound('Tidak ada yang diubah');
  const set = keys.map((k, i) => `${k}=$${i + 2}`).join(',');
  const { rows } = await query(`UPDATE items SET ${set} WHERE id=$1 RETURNING *`, [id, ...keys.map((k) => b[k])]);
  if (!rows[0]) throw notFound('Item tidak ditemukan');
  res.json({ data: withStatus(rows[0]) });
});
r.put('/:id/components', requireRole('owner'), validate(z.object({ components: z.array(z.object({ component_id: intId, qty: z.number().int().positive().max(10000) })).max(30) })), async (req, res) => {
  const id = intId.parse(req.params.id), list = req.valid.body.components;
  if (new Set(list.map((x) => x.component_id)).size !== list.length) throw conflict('DUPLICATE_COMPONENT', 'Bahan tidak boleh dobel');
  await tx(async (c) => {
    const it = await c.query('SELECT id FROM items WHERE id=$1', [id]); if (!it.rows[0]) throw notFound('Item tidak ditemukan');
    if (list.some((x) => x.component_id === id)) throw conflict('SELF_COMPONENT', 'Item tidak boleh jadi bahan dirinya sendiri');
    if (list.length) {
      const m = await c.query(`SELECT id FROM items WHERE id = ANY($1::int[]) AND kind='material' AND track_inventory`, [list.map((x) => x.component_id)]);
      if (m.rowCount !== list.length) throw conflict('INVALID_COMPONENT', 'Bahan harus item bertipe material dengan stok dilacak');
    }
    await c.query('DELETE FROM item_components WHERE item_id=$1', [id]);
    for (const x of list) await c.query('INSERT INTO item_components(item_id,component_id,qty) VALUES ($1,$2,$3)', [id, x.component_id, x.qty]);
  });
  res.json({ ok: true, count: list.length });
});
export default r;
