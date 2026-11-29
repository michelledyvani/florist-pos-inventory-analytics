import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { boot, client, newKey, OWNER, ADMIN } from './helpers.js';

let ctx, owner, kasir;
before(async () => { ctx = await boot(); owner = client(ctx.base); kasir = client(ctx.base); await owner.login(...OWNER); await kasir.login(...ADMIN); });
after(async () => ctx.close());

test('data simulasi ter-seed: 61 item, 1.303 nota, 1.021 pergerakan stok, 1.997 catatan kas', async () => {
  const q = async (t) => Number((await ctx.db.query(`SELECT count(*) FROM ${t}`)).rows[0].count);
  assert.deepEqual([await q('items'), await q('sales'), await q('stock_movements'), await q('cash_entries')], [61, 1303, 1021, 1997]);
});
test('ringkasan keuangan cocok dengan hasil Data Science: pemasukan, pengeluaran, laba/rugi, saldo kas', async () => {
  const s = (await owner.get('/finance/summary')).data.data;
  assert.equal(s.income, 354942500); assert.equal(s.expense, 308432500); assert.equal(s.profit, 46510000); assert.equal(s.balance, 66510000);
  assert.equal(s.balance, 20000000 + s.profit, 'saldo = modal + laba/rugi (modal bukan pemasukan)');
});
test('laba/rugi per rentang tanggal dan per bulan', async () => {
  const s = (await owner.get('/finance/summary?from=2025-09-01&to=2025-09-30')).data.data;
  assert.equal(s.monthly.length, 1); assert.equal(s.monthly[0].month, '2025-09'); assert.equal(s.profit, s.income - s.expense);
  assert.equal((await owner.get('/finance/summary?from=2025-9-1')).status, 400);
});
test('stok seed konsisten: stok item = stok_sesudah pergerakan terakhir untuk setiap item terlacak', async () => {
  const { rows } = await ctx.db.query(`SELECT i.sku FROM items i JOIN LATERAL (SELECT stock_after FROM stock_movements m WHERE m.item_id=i.id ORDER BY m.move_date DESC, m.id DESC LIMIT 1) l ON true WHERE i.track_inventory AND i.stock <> l.stock_after`);
  assert.equal(rows.length, 0, 'ada item dengan stok berbeda dari riwayat: ' + rows.map((r) => r.sku));
});
test('catat pengeluaran: kategori valid, idempoten, tidak boleh nol/negatif, Admin ditolak', async () => {
  const body = { category: 'Listrik & Air', amount: 350000, payment_method: 'Transfer Bank', description: 'Tagihan listrik bulan ini' }, key = newKey(), b0 = (await owner.get('/finance/summary')).data.data.balance;
  assert.equal((await owner.postWithKey('/finance/expenses', body, key)).status, 201);
  assert.equal((await owner.postWithKey('/finance/expenses', body, key)).status, 409);
  assert.equal((await owner.get('/finance/summary')).data.data.balance, b0 - 350000);
  assert.equal((await owner.postKey('/finance/expenses', { ...body, amount: 0 })).status, 400); assert.equal((await owner.postKey('/finance/expenses', { ...body, amount: -5 })).status, 400);
  assert.equal((await owner.postKey('/finance/expenses', { ...body, category: 'Penjualan Buket' })).status, 400);
  assert.equal((await kasir.postKey('/finance/expenses', body)).status, 403);
});
test('modal awal hanya boleh satu kali', async () => {
  assert.equal((await owner.post('/finance/capital', { amount: 1000000 })).status, 409);
});
test('buku kas: filter jenis/kategori/tanggal dan paginasi', async () => {
  const r = (await owner.get('/finance/entries?type=Expense&category=Gaji%20Karyawan&size=5')).data;
  assert.ok(r.total >= 12 && r.data.length === 5 && r.data.every((x) => x.category === 'Gaji Karyawan'));
});
test('laporan CSV: header kolom, tipe konten, dan perlindungan formula injection', async () => {
  await owner.post('/finance/expenses', { category: 'Biaya Lain-lain', amount: 1000, payment_method: 'Tunai', description: '=HYPERLINK("http://jahat")' }, { 'Idempotency-Key': newKey() });
  const r = await owner.get('/reports/cashbook?format=csv'); assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /text\/csv/);
  const lines = r.data.split('\r\n'); assert.equal(lines[0].replace('﻿', ''), 'tanggal,jenis,kategori,nominal,metode,referensi,keterangan');
  assert.ok(lines.length >= 1999); assert.ok(r.data.includes(`"'=HYPERLINK`) && !/,=HYPERLINK/.test(r.data));
  const s = await owner.get('/reports/sales?format=csv'); assert.ok(s.data.split('\r\n').length >= 1304);
  const st = await owner.get('/reports/stock?format=csv'); assert.match(st.data, /status/);
});
test('ringkasan laporan penjualan: 1.241 selesai, 38 batal, 24 refund', async () => {
  const r = (await owner.get('/reports/sales?from=2025-09-01&to=2026-08-31')).data.data;
  assert.equal(r.ringkasan.selesai, 1241); assert.equal(r.ringkasan.batal, 38); assert.equal(r.ringkasan.refund, 24); assert.equal(r.produk_terlaris.length, 10);
});
test('analitik: prediksi dan metrik model dari Data Science terbaca (read-only)', async () => {
  const p = await owner.get('/analytics/predictions'); assert.equal(p.status, 200); assert.equal(p.data.items.length, 16); assert.equal(p.data.meta.sumber, 'dataset simulasi');
  const m = await owner.get('/analytics/model-info'); assert.equal(m.status, 200); assert.ok(m.data.peramalan.length >= 10 && m.data.risiko.length === 6);
  const q = await owner.get('/analytics/data-quality'); assert.equal(q.data.laporan.aturan_lulus, 16);
});
test('endpoint tidak dikenal -> 404 JSON, JSON rusak -> 400', async () => {
  assert.equal((await owner.get('/tidak-ada')).status, 404);
  const res = await fetch(ctx.base + '/items', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'rcms', Cookie: 'rcms_token=x' }, body: '{rusak' }); assert.ok([400, 401].includes(res.status));
});
test('analitik: CSV dengan koma dalam tanda kutip terbaca benar (validasi V06 berstatus LULUS)', async () => {
  const q = (await owner.get('/analytics/data-quality')).data;
  assert.equal(q.validasi.length, 16); assert.ok(q.validasi.every((v) => v.status === 'LULUS'), JSON.stringify(q.validasi.filter((v) => v.status !== 'LULUS')));
});
test('/auth/me tanpa sesi mengembalikan 200 dengan user null (bukan 401)', async () => {
  const r = await client(ctx.base).get('/auth/me'); assert.equal(r.status, 200); assert.equal(r.data.user, null);
});
