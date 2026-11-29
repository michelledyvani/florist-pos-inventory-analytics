import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { boot, client, newKey, OWNER, ADMIN } from './helpers.js';

let ctx, owner, kasir;
before(async () => { ctx = await boot(); owner = client(ctx.base); kasir = client(ctx.base); await owner.login(...OWNER); await kasir.login(...ADMIN); });
after(async () => ctx.close());

const item = async (sku) => (await ctx.db.query('SELECT * FROM items WHERE sku=$1', [sku])).rows[0];
const stock = async (sku) => (await item(sku)).stock;
const countRows = async (t) => Number((await ctx.db.query(`SELECT count(*) FROM ${t}`)).rows[0].count);
const buket = async () => (await ctx.db.query(`SELECT i.* FROM items i WHERE group_name='Buket' AND EXISTS (SELECT 1 FROM item_components c WHERE c.item_id=i.id) ORDER BY id LIMIT 1`)).rows[0];

test('penjualan buket memotong bahan sesuai resep, mencatat riwayat stok dan kas dalam satu transaksi', async () => {
  const b = await buket(), krt0 = await stock('BHN-KRT'), pta0 = await stock('BHN-PTA'), cash0 = await countRows('cash_entries');
  const r = await kasir.postKey('/sales', { channel: 'POS', payment_method: 'QRIS', discount: 5000, items: [{ item_id: b.id, qty: 2 }] });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(r.data.data.total, b.sell_price_pos * 2 - 5000);
  assert.equal(await stock('BHN-KRT'), krt0 - 4); assert.equal(await stock('BHN-PTA'), pta0 - 4);
  const mv = (await ctx.db.query(`SELECT * FROM stock_movements WHERE reference=$1`, [r.data.data.invoice_no])).rows;
  assert.ok(mv.length >= 4 && mv.every((m) => m.source === 'Pemakaian Produksi' && m.stock_before + m.qty === m.stock_after));
  assert.equal(await countRows('cash_entries'), cash0 + 1);
  const ce = (await ctx.db.query(`SELECT * FROM cash_entries WHERE reference=$1`, [r.data.data.invoice_no])).rows[0];
  assert.equal(ce.entry_type, 'Income'); assert.equal(ce.amount, r.data.data.total); assert.equal(ce.category, 'Penjualan Buket');
});

test('idempotensi: kirim ulang Idempotency-Key yang sama -> 409 DUPLICATE_SUBMISSION dan stok tidak terpotong dua kali', async () => {
  const b = await buket(), key = newKey(), body = { channel: 'POS', payment_method: 'Tunai', items: [{ item_id: b.id, qty: 1 }] };
  const s0 = await stock('BHN-KRT'), n0 = await countRows('sales');
  assert.equal((await kasir.postWithKey('/sales', body, key)).status, 201);
  const dup = await kasir.postWithKey('/sales', body, key);
  assert.equal(dup.status, 409); assert.equal(dup.data.error.code, 'DUPLICATE_SUBMISSION'); assert.ok(dup.data.error.details.previous.invoice_no);
  assert.equal(await stock('BHN-KRT'), s0 - 2); assert.equal(await countRows('sales'), n0 + 1);
});
test('tanpa Idempotency-Key -> 400', async () => {
  const b = await buket(); const r = await kasir.post('/sales', { payment_method: 'Tunai', items: [{ item_id: b.id, qty: 1 }] }); assert.equal(r.status, 400);
});
test('stok tidak cukup -> 409 INSUFFICIENT_STOCK dan tidak ada perubahan sama sekali (rollback)', async () => {
  const b = await buket(), s0 = await stock('BHN-KRT'), n0 = await countRows('sales'), m0 = await countRows('stock_movements'), c0 = await countRows('cash_entries');
  const r = await kasir.postKey('/sales', { payment_method: 'Tunai', items: [{ item_id: b.id, qty: 9000 }] });
  assert.equal(r.status, 409); assert.equal(r.data.error.code, 'INSUFFICIENT_STOCK'); assert.ok(r.data.error.details.length > 0);
  assert.equal(await stock('BHN-KRT'), s0); assert.equal(await countRows('sales'), n0); assert.equal(await countRows('stock_movements'), m0); assert.equal(await countRows('cash_entries'), c0);
});
test('validasi input: qty 0, diskon melebihi total, item tidak ada, bahan tidak boleh dijual', async () => {
  const b = await buket(), krt = await item('BHN-KRT');
  assert.equal((await kasir.postKey('/sales', { payment_method: 'Tunai', items: [{ item_id: b.id, qty: 0 }] })).status, 400);
  assert.equal((await kasir.postKey('/sales', { payment_method: 'Tunai', discount: 99999999, items: [{ item_id: b.id, qty: 1 }] })).status, 400);
  assert.equal((await kasir.postKey('/sales', { payment_method: 'Tunai', items: [{ item_id: 999999, qty: 1 }] })).status, 404);
  assert.equal((await kasir.postKey('/sales', { payment_method: 'Tunai', items: [{ item_id: krt.id, qty: 1 }] })).status, 400);
  assert.equal((await kasir.postKey('/sales', { payment_method: 'Kartu', items: [{ item_id: b.id, qty: 1 }] })).status, 400);
});
test('konkurensi: 8 penjualan paralel untuk stok 3 -> tepat 3 berhasil, 5 ditolak, stok akhir 0 (tidak minus)', async () => {
  const created = await owner.post('/items', { sku: 'TST-KONKUREN', name: 'Item Uji Konkurensi', group_name: 'Bunga Satuan', kind: 'product', track_inventory: true, opening_stock: 3, sell_price_pos: 10000, sell_price_online: 12000 });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const id = created.data.data.id;
  const rs = await Promise.all(Array.from({ length: 8 }, () => kasir.postKey('/sales', { payment_method: 'Tunai', items: [{ item_id: id, qty: 1 }] })));
  assert.equal(rs.filter((r) => r.status === 201).length, 3); assert.equal(rs.filter((r) => r.status === 409).length, 5);
  assert.equal(await stock('TST-KONKUREN'), 0);
});
test('konkurensi: request IDENTIK (key sama) dikirim paralel -> hanya satu nota terbentuk', async () => {
  const b = await buket(), key = newKey(), n0 = await countRows('sales');
  const rs = await Promise.all(Array.from({ length: 5 }, () => kasir.postWithKey('/sales', { payment_method: 'Tunai', items: [{ item_id: b.id, qty: 1 }] }, key)));
  assert.equal(rs.filter((r) => r.status === 201).length, 1); assert.equal(await countRows('sales'), n0 + 1);
});
test('pembatalan nota (Owner): stok kembali, kas dibalik, pemasukan neto tidak berubah; Admin tidak boleh; dua kali ditolak', async () => {
  const b = await buket(), before = (await owner.get('/finance/summary')).data.data, krt0 = await stock('BHN-KRT');
  const s = (await kasir.postKey('/sales', { payment_method: 'Tunai', items: [{ item_id: b.id, qty: 3 }] })).data.data;
  assert.equal(await stock('BHN-KRT'), krt0 - 6);
  assert.equal((await kasir.post(`/sales/${s.id}/void`, { type: 'cancel', reason: 'salah input' })).status, 403);
  assert.equal((await owner.post(`/sales/${s.id}/void`, { type: 'cancel', reason: 'salah input kasir' })).status, 200);
  assert.equal(await stock('BHN-KRT'), krt0); const after = (await owner.get('/finance/summary')).data.data;
  assert.equal(after.income, before.income); assert.equal(after.expense, before.expense); assert.equal(after.balance, before.balance);
  assert.equal((await owner.post(`/sales/${s.id}/void`, { type: 'cancel', reason: 'dobel' })).status, 409);
  assert.equal((await owner.get('/sales/' + s.id)).data.data.status, 'Cancelled');
});
test('refund: uang kembali (pengeluaran), stok tidak kembali', async () => {
  const b = await buket(), s = (await kasir.postKey('/sales', { payment_method: 'Tunai', items: [{ item_id: b.id, qty: 1 }] })).data.data, krt = await stock('BHN-KRT'), before = (await owner.get('/finance/summary')).data.data;
  assert.equal((await owner.post(`/sales/${s.id}/void`, { type: 'refund', reason: 'pelanggan batal beli' })).status, 200);
  const after = (await owner.get('/finance/summary')).data.data;
  assert.equal(await stock('BHN-KRT'), krt); assert.equal(after.expense, before.expense + s.total); assert.equal(after.income, before.income);
});
test('append-only: UPDATE/DELETE langsung ke riwayat stok, buku kas, dan nota ditolak database', async () => {
  for (const sql of ['UPDATE stock_movements SET qty = qty + 1', 'DELETE FROM stock_movements', 'UPDATE cash_entries SET amount = 1', 'DELETE FROM cash_entries', 'DELETE FROM sales', 'UPDATE sales SET total = 1']) {
    await assert.rejects(ctx.db.query(sql), (e) => e.code === '23000', sql);
  }
});
test('pembelian: stok masuk, kas keluar, harga beli diperbarui, idempoten', async () => {
  const krt = await item('BHN-KRT'), key = newKey(), s0 = krt.stock, body = { payment_method: 'Transfer Bank', supplier: 'Toko Kertas Bekasi', items: [{ item_id: krt.id, qty: 100, unit_cost: 2000 }] };
  const r = await kasir.postWithKey('/purchases', body, key); assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal(await stock('BHN-KRT'), s0 + 100); assert.equal((await item('BHN-KRT')).buy_price, 2000);
  const ce = (await ctx.db.query('SELECT * FROM cash_entries WHERE reference=$1', [r.data.data.po_no])).rows[0]; assert.equal(ce.amount, 200000); assert.equal(ce.category, 'Pembelian Bahan Baku'); assert.equal(ce.entry_type, 'Expense');
  assert.equal((await kasir.postWithKey('/purchases', body, key)).status, 409); assert.equal(await stock('BHN-KRT'), s0 + 100);
});
test('penyesuaian stok: opname menyetel stok fisik, susut mengurangi, stok tidak boleh minus', async () => {
  const k = await item('BHN-KWT');
  const o = await kasir.postKey('/stock/adjustments', { item_id: k.id, kind: 'opname', qty: 20, note: 'hitung fisik akhir bulan' }); assert.equal(o.status, 201); assert.equal(await stock('BHN-KWT'), 20);
  assert.equal((await kasir.postKey('/stock/adjustments', { item_id: k.id, kind: 'susut', qty: 3, note: 'rusak terkena air' })).status, 201); assert.equal(await stock('BHN-KWT'), 17);
  assert.equal((await kasir.postKey('/stock/adjustments', { item_id: k.id, kind: 'susut', qty: 500, note: 'terlalu banyak' })).status, 409);
  assert.equal((await kasir.postKey('/stock/adjustments', { item_id: k.id, kind: 'opname', qty: 17, note: 'sama dengan sistem' })).status, 400);
});
test('status stok HABIS/MENIPIS/AMAN dihitung dari stok minimum', async () => {
  const k = await item('BHN-LEM'); await owner.post('/stock/adjustments', { item_id: k.id, kind: 'opname', qty: k.min_stock, note: 'uji batas minimum' }, { 'Idempotency-Key': newKey() });
  assert.equal((await owner.get('/items/' + k.id)).data.data.status, 'MENIPIS');
  await owner.post('/stock/adjustments', { item_id: k.id, kind: 'opname', qty: 0, note: 'uji habis total' }, { 'Idempotency-Key': newKey() }); assert.equal((await owner.get('/items/' + k.id)).data.data.status, 'HABIS');
  await owner.post('/stock/adjustments', { item_id: k.id, kind: 'opname', qty: k.min_stock + 10, note: 'uji aman lagi' }, { 'Idempotency-Key': newKey() }); assert.equal((await owner.get('/items/' + k.id)).data.data.status, 'AMAN');
  const l = await owner.get('/items?status=AMAN&tracked=true'); assert.ok(l.data.data.every((x) => x.status === 'AMAN'));
});
test('Admin tidak boleh ubah harga; Owner boleh; SKU dobel 409', async () => {
  const b = await buket();
  assert.equal((await kasir.patch('/items/' + b.id, { sell_price_pos: 1 })).status, 409);
  assert.equal((await owner.patch('/items/' + b.id, { sell_price_pos: b.sell_price_pos + 1000 })).data.data.sell_price_pos, b.sell_price_pos + 1000);
  assert.equal((await owner.post('/items', { sku: 'tst-konkuren', name: 'Dobel', group_name: 'Buket', kind: 'product' })).status, 409);
});
