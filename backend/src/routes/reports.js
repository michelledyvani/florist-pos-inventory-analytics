import { Router } from 'express';
import { z } from 'zod';
import { query } from '../lib/db.js';
import { validate, dateStr } from '../lib/validate.js';
import { sendCsv } from '../lib/csv.js';
import { summary } from './finance.js';
import { stockStatus } from '../lib/inventory.js';

const r = Router();
const q = z.object({ from: dateStr.optional(), to: dateStr.optional(), format: z.enum(['json', 'csv']).default('json') });
const range = (c, v, p, w) => { if (v.from) { p.push(v.from); w.push(`${c} >= $${p.length}`); } if (v.to) { p.push(v.to); w.push(`${c} <= $${p.length}`); } };

r.get('/sales', validate(q, 'query'), async (req, res) => {
  const v = req.valid.query, w = ['1=1'], p = []; range('s.sale_date', v, p, w);
  const rows = (await query(`SELECT s.invoice_no, s.sale_date AS tanggal, s.channel AS kanal, s.payment_method AS metode_bayar, s.status, i.sku, i.name AS produk, i.variant AS varian, si.qty, si.unit_price AS harga_satuan, s.discount AS diskon_nota, s.total AS total_nota
    FROM sales s JOIN sale_items si ON si.sale_id=s.id JOIN items i ON i.id=si.item_id WHERE ${w.join(' AND ')} ORDER BY s.sale_date, s.id, si.id`, p)).rows;
  if (v.format === 'csv') return sendCsv(res, 'laporan_penjualan.csv', rows, ['invoice_no', 'tanggal', 'kanal', 'metode_bayar', 'status', 'sku', 'produk', 'varian', 'qty', 'harga_satuan', 'diskon_nota', 'total_nota']);
  const top = (await query(`SELECT i.name AS produk, sum(si.qty) AS qty, sum(si.qty*si.unit_price) AS nilai FROM sales s JOIN sale_items si ON si.sale_id=s.id JOIN items i ON i.id=si.item_id WHERE ${w.join(' AND ')} AND s.status='Completed' GROUP BY 1 ORDER BY 2 DESC LIMIT 10`, p)).rows;
  const t = (await query(`SELECT count(*) FILTER (WHERE status='Completed') AS selesai, count(*) FILTER (WHERE status='Cancelled') AS batal, count(*) FILTER (WHERE status='Refunded') AS refund, COALESCE(sum(total) FILTER (WHERE status='Completed'),0) AS omzet FROM sales s WHERE ${w.join(' AND ')}`, p)).rows[0];
  res.json({ data: { ringkasan: t, produk_terlaris: top, baris: rows.length } });
});
r.get('/stock', validate(z.object({ format: z.enum(['json', 'csv']).default('json') }), 'query'), async (req, res) => {
  const rows = (await query(`SELECT sku, name, variant, unit, stock, min_stock, track_inventory FROM items WHERE active AND track_inventory ORDER BY name, variant`)).rows.map((x) => ({ ...x, status: stockStatus(x) }));
  if (req.valid.query.format === 'csv') return sendCsv(res, 'laporan_stok.csv', rows, ['sku', 'name', 'variant', 'unit', 'stock', 'min_stock', 'status']);
  res.json({ data: rows });
});
r.get('/cashbook', validate(q, 'query'), async (req, res) => {
  const v = req.valid.query, w = ['1=1'], p = []; range('entry_date', v, p, w);
  const rows = (await query(`SELECT entry_date AS tanggal, entry_type AS jenis, category AS kategori, amount AS nominal, payment_method AS metode, reference AS referensi, description AS keterangan FROM cash_entries WHERE ${w.join(' AND ')} ORDER BY entry_date, id`, p)).rows;
  if (v.format === 'csv') return sendCsv(res, 'buku_kas.csv', rows, ['tanggal', 'jenis', 'kategori', 'nominal', 'metode', 'referensi', 'keterangan']);
  res.json({ data: await summary(v.from, v.to) });
});
export default r;
