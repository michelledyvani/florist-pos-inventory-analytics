import { conflict } from './errors.js';

/** Kunci baris item (urut id agar tidak deadlock) dan kembalikan peta id -> item. */
export async function lockItems(client, ids) {
  const uniq = [...new Set(ids)].sort((a, b) => a - b);
  const r = await client.query('SELECT * FROM items WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE', [uniq]);
  return new Map(r.rows.map((x) => [x.id, x]));
}

/** Catat satu pergerakan stok dan perbarui stok item. Item harus sudah dikunci. */
export async function moveStock(client, { item, delta, source, type, reference, note, date, userId }) {
  const before = item.stock, after = before + delta;
  if (after < 0) throw conflict('INSUFFICIENT_STOCK', `Stok ${item.name} (${item.sku}) tidak cukup`, [{ sku: item.sku, name: item.name, stock: before, needed: -delta }]);
  await client.query('UPDATE items SET stock=$2 WHERE id=$1', [item.id, after]);
  await client.query(
    `INSERT INTO stock_movements(item_id, move_date, movement_type, source, qty, stock_before, stock_after, reference, note, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [item.id, date, type, source, delta, before, after, reference || null, note || null, userId],
  );
  item.stock = after;
}

export const stockStatus = (i) => (!i.track_inventory ? null : i.stock <= 0 ? 'HABIS' : i.stock <= i.min_stock ? 'MENIPIS' : 'AMAN');

export const SALE_CATEGORY = {
  Buket: 'Penjualan Buket', Bloombox: 'Penjualan Bloombox', 'Bunga Satuan': 'Penjualan Bunga Satuan',
  'Jasa Dekorasi': 'Jasa Dekorasi', Sewa: 'Sewa Perlengkapan Acara',
};
