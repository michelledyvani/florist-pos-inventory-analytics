/** Ukur latensi API pada data simulasi. Pakai: node scripts/bench.js  (API harus berjalan di :4000, DB berisi seed) */
const BASE = process.env.API || 'http://localhost:4000/api/v1';
let cookie = '';
const call = async (m, u, b, h = {}) => {
  const t = performance.now();
  const r = await fetch(BASE + u, { method: m, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'rcms', ...(cookie ? { Cookie: cookie } : {}), ...h }, body: b ? JSON.stringify(b) : undefined });
  const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
  const j = await r.json().catch(() => null); return { ms: performance.now() - t, status: r.status, j };
};
const pct = (a, p) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))];
const stats = (a) => ({ n: a.length, p50: +pct(a, .5).toFixed(1), p95: +pct(a, .95).toFixed(1), max: +Math.max(...a).toFixed(1) });
await call('POST', '/auth/login', { email: 'owner@roemahcraft.id', password: 'Owner#2026' });
const items = (await call('GET', '/items')).j.data; const dagang = items.find((i) => i.group_name === 'Bunga Satuan' && i.stock > 150);
const out = {};
for (const [name, path] of [['GET /dashboard', '/dashboard'], ['GET /items', '/items'], ['GET /finance/summary', '/finance/summary'], ['GET /sales?page=1', '/sales'], ['GET /reports/sales (1.303 baris)', '/reports/sales?format=json']]) {
  const t = []; for (let i = 0; i < 30; i++) t.push((await call('GET', path)).ms); out[name] = stats(t);
}
const t = []; let ok = 0;
for (let i = 0; i < 100; i++) { const r = await call('POST', '/sales', { payment_method: 'Tunai', items: [{ item_id: dagang.id, qty: 1 }] }, { 'Idempotency-Key': `bench-${Date.now()}-${i}` }); t.push(r.ms); if (r.status === 201) ok++; }
out['POST /sales (berurutan, 1 item)'] = { ...stats(t), berhasil: ok };
const t0 = performance.now(), rs = await Promise.all(Array.from({ length: 50 }, (_, i) => call('GET', '/dashboard')));
out['50 GET /dashboard paralel'] = { total_ms: +(performance.now() - t0).toFixed(0), semua_200: rs.every((r) => r.status === 200), ...stats(rs.map((r) => r.ms)) };
console.log(JSON.stringify(out, null, 2));
