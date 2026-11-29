import { Router } from 'express';
import { query } from '../lib/db.js';
import { summary } from './finance.js';
import { today } from '../lib/validate.js';

const r = Router();
r.get('/', async (req, res) => {
  const t = today(), m0 = t.slice(0, 8) + '01', d30 = new Date(Date.parse(t) - 29 * 86400e3).toISOString().slice(0, 10);
  const owner = req.user.role === 'owner';
  const [today_, daily, top, low, counts, fin] = await Promise.all([
    query(`SELECT count(*) FILTER (WHERE status='Completed') AS nota, COALESCE(sum(total) FILTER (WHERE status='Completed'),0) AS omzet FROM sales WHERE sale_date=$1`, [t]),
    query(`SELECT sale_date AS tanggal, count(*) AS nota, sum(total) AS omzet FROM sales WHERE status='Completed' AND sale_date >= $1 GROUP BY 1 ORDER BY 1`, [d30]),
    query(`SELECT i.name AS produk, sum(si.qty) AS qty FROM sales s JOIN sale_items si ON si.sale_id=s.id JOIN items i ON i.id=si.item_id WHERE s.status='Completed' AND s.sale_date >= $1 GROUP BY 1 ORDER BY 2 DESC LIMIT 5`, [d30]),
    query(`SELECT id, sku, name, variant, unit, stock, min_stock, CASE WHEN stock<=0 THEN 'HABIS' ELSE 'MENIPIS' END AS status FROM items WHERE active AND track_inventory AND stock <= min_stock ORDER BY (stock::float/NULLIF(min_stock,0)) NULLS FIRST, name LIMIT 8`),
    query(`SELECT count(*) FILTER (WHERE track_inventory AND stock<=0) AS habis, count(*) FILTER (WHERE track_inventory AND stock>0 AND stock<=min_stock) AS menipis, count(*) FILTER (WHERE track_inventory) AS dilacak FROM items WHERE active`),
    owner ? summary(m0, t) : null,
  ]);
  res.json({ data: { tanggal: t, hari_ini: today_.rows[0], harian_30_hari: daily.rows, terlaris_30_hari: top.rows, stok_perhatian: low.rows, stok: counts.rows[0], keuangan_bulan_ini: fin ? { income: fin.income, expense: fin.expense, profit: fin.profit } : null, saldo_kas: fin ? (await summary(null, t)).balance : null } });
});
export default r;
