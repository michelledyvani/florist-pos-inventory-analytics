import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const ADMIN_URL = process.env.TEST_ADMIN_URL || 'postgres://postgres:postgres@localhost:5432/postgres';
const TEST_DB = 'rcms_test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || `postgres://postgres:postgres@localhost:5432/${TEST_DB}`;
process.env.JWT_SECRET = 'test-secret';

/** Buat DB uji bersih + skema + data simulasi, lalu jalankan API di port acak. */
export async function boot() {
  const root = new pg.Client({ connectionString: ADMIN_URL }); await root.connect();
  await root.query(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='${TEST_DB}' AND pid <> pg_backend_pid()`);
  await root.query(`DROP DATABASE IF EXISTS ${TEST_DB}`); await root.query(`CREATE DATABASE ${TEST_DB}`); await root.end();
  const dbm = await import('../src/lib/db.js');
  await dbm.pool.query(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../db/schema.sql'), 'utf8'));
  const { seed } = await import('../scripts/seed.js'); await seed({ reset: true });
  const { createApp } = await import('../src/app.js');
  const server = createApp().listen(0); const base = `http://localhost:${server.address().port}/api/v1`;
  return { base, db: dbm.pool, close: async () => { server.close(); await dbm.pool.end(); } };
}

let n = 0;
export const newKey = () => `test-key-${Date.now()}-${++n}-${Math.random().toString(36).slice(2, 8)}`;

/** Klien kecil dengan cookie sesi. */
export function client(base) {
  let cookie = '';
  const call = async (method, url, body, headers = {}) => {
    const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'rcms', ...(cookie ? { Cookie: cookie } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
    const sc = res.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    const ct = res.headers.get('content-type') || ''; const data = ct.includes('json') ? await res.json() : await res.text();
    return { status: res.status, data, headers: res.headers };
  };
  return {
    get: (u, h) => call('GET', u, null, h), post: (u, b, h) => call('POST', u, b, h), patch: (u, b, h) => call('PATCH', u, b, h), put: (u, b, h) => call('PUT', u, b, h),
    postKey: (u, b) => call('POST', u, b, { 'Idempotency-Key': newKey() }), postWithKey: (u, b, key) => call('POST', u, b, { 'Idempotency-Key': key }),
    login: (email, password) => call('POST', '/auth/login', { email, password }), raw: call,
  };
}
export const OWNER = ['owner@roemahcraft.id', 'Owner#2026'], ADMIN = ['kasir@roemahcraft.id', 'Kasir#2026'];
