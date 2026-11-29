/**
 * Isi database dengan DATA SIMULASI dari paket Data Science (data-science/data/processed/*.csv)
 * + 2 akun demo. Pakai:  node scripts/seed.js --reset
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, tx } from '../src/lib/db.js';
import { hashPassword } from '../src/lib/auth.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.DS_DIR || path.resolve(here, '../../data-science/data/processed');

function parseCsv(text) { // CSV sederhana (tanpa koma dalam tanda kutip kecuali di-quote)
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n') { row.push(cur.replace(/\r$/, '')); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  const [h, ...b] = rows;
  return b.filter((r) => r.length === h.length).map((r) => Object.fromEntries(h.map((k, i) => [k, r[i]])));
}
const load = (n) => parseCsv(fs.readFileSync(path.join(DIR, `${n}_clean.csv`), 'utf8'));

export async function seed({ reset = false, ownerPw = process.env.SEED_OWNER_PW || 'Owner#2026', adminPw = process.env.SEED_ADMIN_PW || 'Kasir#2026' } = {}) {
  const pm = load('product_master'), sales = load('sales_transaction'), inv = load('inventory_movement'), fin = load('financial_transaction');
  await tx(async (c) => {
    const has = (await c.query('SELECT count(*) FROM users')).rows[0].count;
    if (has > 0 && !reset) throw new Error('Database sudah berisi data. Jalankan dengan --reset untuk mengosongkan dulu.');
    if (reset) await c.query('ALTER TABLE stock_movements DISABLE TRIGGER trg_moves_append_only; ALTER TABLE cash_entries DISABLE TRIGGER trg_cash_append_only; ALTER TABLE sales DISABLE TRIGGER trg_sales_protect;'
      + ' TRUNCATE submission_keys, cash_entries, stock_movements, purchase_items, purchases, sale_items, sales, item_components, items, users RESTART IDENTITY CASCADE;'
      + ' ALTER TABLE stock_movements ENABLE TRIGGER trg_moves_append_only; ALTER TABLE cash_entries ENABLE TRIGGER trg_cash_append_only; ALTER TABLE sales ENABLE TRIGGER trg_sales_protect;'
      + ' ALTER SEQUENCE invoice_seq RESTART; ALTER SEQUENCE po_seq RESTART;');
    const owner = (await c.query(`INSERT INTO users(name,email,password_hash,role) VALUES ('Ibu Owner','owner@roemahcraft.id',$1,'owner') RETURNING id`, [hashPassword(ownerPw)])).rows[0].id;
    const admin = (await c.query(`INSERT INTO users(name,email,password_hash,role) VALUES ('Kasir Roemah','kasir@roemahcraft.id',$1,'admin') RETURNING id`, [hashPassword(adminPw)])).rows[0].id;
    const itemId = new Map();
    for (const p of pm) {
      const kind = p.group === 'Bahan Pendukung' ? 'material' : ['Jasa Dekorasi', 'Sewa'].includes(p.group) ? 'service' : 'product';
      const r = await c.query(`INSERT INTO items(sku,name,variant,group_name,kind,unit,buy_price,sell_price_pos,sell_price_online,track_inventory,stock,min_stock) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
        [p.sku, p.product, p.variant === p.product ? '' : p.variant, p.group, kind, p.unit, p.buy_price, p.sell_price_pos, p.sell_price_online, p.track_inventory === 'True', p.track_inventory === 'True' ? Number(p.current_stock) : 0, Number(p.minimum_stock)]);
      itemId.set(p.sku, r.rows[0].id);
    }
    // Resep CONTOH untuk demo (bukan data asli): bahan yang dipotong otomatis saat produk terjual.
    const recipe = (sku) => {
      const name = pm.find((x) => x.sku === sku);
      if (name.group === 'Buket') {
        const base = [['BHN-KRT', 2], ['BHN-PTA', 2], ['BHN-KTU', 1], ['BHN-CLP', 2]];
        if (/Boneka/.test(name.variant)) base.push(['BHN-BNK', 1]); if (/Snack/.test(name.variant)) base.push(['BHN-SNK', 1]);
        return base;
      }
      if (name.group === 'Bloombox') return [['BHN-BOX', 1], ['BHN-FMF', 1], ['BHN-KTU', 1], ['BHN-PTA', 1]];
      return [];
    };
    for (const p of pm) for (const [sku, qty] of recipe(p.sku)) await c.query('INSERT INTO item_components(item_id,component_id,qty) VALUES ($1,$2,$3)', [itemId.get(p.sku), itemId.get(sku), qty]);

    const payBySale = new Map(fin.filter((f) => f.transaction_type === 'Income').map((f) => [f.reference_id, f.payment_method]));
    for (const s of sales) {
      const pay = payBySale.get(s.transaction_id) || (s.sales_channel === 'POS' ? 'Tunai' : 'Transfer Bank'); // transaksi batal tidak punya catatan kas
      const r = await c.query(`INSERT INTO sales(invoice_no,sale_date,channel,payment_method,status,discount,total,created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [s.transaction_id, s.date.slice(0, 10), s.sales_channel, pay, s.transaction_status, Number(s.discount), Number(s.net_amount), s.sales_channel === 'POS' ? admin : owner]);
      await c.query('INSERT INTO sale_items(sale_id,item_id,qty,unit_price) VALUES ($1,$2,$3,$4)', [r.rows[0].id, itemId.get(s.sku), Number(s.sales_qty), Number(s.unit_price_applied)]);
    }
    for (const m of inv) {
      await c.query(`INSERT INTO stock_movements(item_id,move_date,movement_type,source,qty,stock_before,stock_after,reference,note,created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [itemId.get(m.sku), m.date.slice(0, 10), m.movement_type, m.source, Number(m.quantity), Number(m.stock_before), Number(m.stock_after), m.reference_id || null, m.notes || null, owner]);
    }
    const incomeId = new Map();
    const row = async (f, reverses) => (await c.query(`INSERT INTO cash_entries(entry_date,entry_type,category,amount,payment_method,reference,description,reverses_id,created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [f.date.slice(0, 10), f.transaction_type, f.category, Number(f.amount), f.payment_method, f.reference_id === 'TANPA_REFERENSI' ? null : f.reference_id, f.description || null, reverses || null, owner])).rows[0].id;
    for (const f of fin.filter((x) => x.category !== 'Refund Pelanggan')) { const id = await row(f); if (f.transaction_type === 'Income') incomeId.set(f.reference_id, id); }
    for (const f of fin.filter((x) => x.category === 'Refund Pelanggan')) await row(f, incomeId.get(f.reference_id));
  });
  return { items: pm.length, sales: sales.length, movements: inv.length, cash: fin.length };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  seed({ reset: process.argv.includes('--reset') }).then((r) => { console.log('Seed selesai:', r); return pool.end(); }).catch((e) => { console.error(e.message); process.exit(1); });
}
