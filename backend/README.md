# Backend RCMS
API REST Node 22 + Express 5 + PostgreSQL 16. Lihat [`../docs/API.md`](../docs/API.md) dan [`../docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md).

```bash
npm ci
export DATABASE_URL=postgres://postgres:PASSWORD@localhost:5432/rcms JWT_SECRET=isi-acak-panjang
npm run db:migrate          # buat tabel dan trigger
npm run db:seed -- --reset  # isi data simulasi dari ../data-science/data/processed + akun demo
npm start                   # :4000
npm test                    # 36 tes (membuat dan menghapus DB rcms_test; perlu akun yang boleh CREATE DATABASE)
node scripts/bench.js       # ukur latensi
```
Variabel lingkungan: `DATABASE_URL`, `JWT_SECRET`, `PORT`, `CORS_ORIGIN`, `ANALYTICS_DIR`, `DS_DIR`, `COOKIE_SAMESITE`, `TRUST_PROXY`. Untuk tes, `TEST_ADMIN_URL` dan `TEST_DATABASE_URL` bisa diatur bila kredensial Postgres berbeda.
