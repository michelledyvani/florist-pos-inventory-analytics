import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { boot, client, OWNER, ADMIN } from './helpers.js';

let ctx; before(async () => { ctx = await boot(); }); after(async () => ctx.close());

test('health check hidup', async () => {
  const r = await client(ctx.base).get('/health'); assert.equal(r.status, 200); assert.equal(r.data.status, 'ok');
});
test('endpoint terlindungi menolak tanpa login (401)', async () => {
  const r = await client(ctx.base).get('/items'); assert.equal(r.status, 401); assert.equal(r.data.error.code, 'UNAUTHENTICATED');
});
test('login salah ditolak, login benar memasang cookie HttpOnly', async () => {
  const c = client(ctx.base);
  assert.equal((await c.login(OWNER[0], 'salah-salah')).status, 401);
  const ok = await c.login(...OWNER); assert.equal(ok.status, 200); assert.equal(ok.data.user.role, 'owner');
  const sc = ok.headers.get('set-cookie'); assert.match(sc, /HttpOnly/i); assert.match(sc, /SameSite=Lax/i);
  assert.equal((await c.get('/auth/me')).data.user.email, OWNER[0]);
});
test('kata sandi tersimpan sebagai hash scrypt, bukan teks biasa', async () => {
  const { rows } = await ctx.db.query('SELECT password_hash FROM users'); assert.ok(rows.every((r) => r.password_hash.startsWith('scrypt$') && !r.password_hash.includes('2026')));
});
test('pembatas percobaan login: 5 gagal berturut-turut -> 429', async () => {
  const c = client(ctx.base); let last;
  for (let i = 0; i < 6; i++) last = await c.login('pengguna.palsu@roemahcraft.id', 'tebak' + i);
  assert.equal(last.status, 429);
});
test('request ubah-data tanpa header X-Requested-With diblokir (CSRF)', async () => {
  const res = await fetch(ctx.base + '/auth/logout', { method: 'POST' }); assert.equal(res.status, 403);
});
test('RBAC: Admin (kasir) tidak bisa akses keuangan, laporan, pengguna, analitik, tetapi bisa item dan penjualan', async () => {
  const c = client(ctx.base); assert.equal((await c.login(...ADMIN)).status, 200);
  for (const u of ['/finance/summary', '/reports/sales', '/users', '/analytics/predictions']) assert.equal((await c.get(u)).status, 403, u);
  assert.equal((await c.get('/items')).status, 200); assert.equal((await c.get('/sales')).status, 200);
  const d = await c.get('/dashboard'); assert.equal(d.status, 200); assert.equal(d.data.data.keuangan_bulan_ini, null);
});
test('Owner melihat dashboard lengkap dengan saldo kas', async () => {
  const c = client(ctx.base); await c.login(...OWNER); const d = await c.get('/dashboard');
  assert.equal(d.status, 200); assert.equal(d.data.data.saldo_kas, 66510000);
});
test('Owner mengelola pengguna: tambah, email dobel 409, tidak bisa menonaktifkan diri sendiri', async () => {
  const c = client(ctx.base); await c.login(...OWNER);
  const a = await c.post('/users', { name: 'Kasir Dua', email: 'kasir2@roemahcraft.id', password: 'PasswordKuat1', role: 'admin' }); assert.equal(a.status, 201);
  assert.equal((await c.post('/users', { name: 'Kasir Dua', email: 'kasir2@roemahcraft.id', password: 'PasswordKuat1', role: 'admin' })).status, 409);
  assert.equal((await c.post('/users', { name: 'X', email: 'bukan-email', password: '123', role: 'admin' })).status, 400);
  const me = (await c.get('/auth/me')).data.user; assert.equal((await c.patch('/users/' + me.id, { active: false })).status, 409);
});
