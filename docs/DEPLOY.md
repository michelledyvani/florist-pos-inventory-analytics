# Panduan Deploy (paket gratis)

Plan menargetkan aplikasi dapat diakses lewat tautan web. Repo ini siap di-deploy, tetapi **belum di-deploy** dari sini (butuh akun milikmu). Dua jalur:

## A. Satu mesin dengan Docker (paling mudah untuk demo)
```bash
cp .env.example .env            # isi POSTGRES_PASSWORD dan JWT_SECRET
docker compose up --build -d
docker compose run --rm api sh -c "node scripts/migrate.js && node scripts/seed.js --reset"
```
Buka http://localhost:8080 (aplikasi) dan http://localhost:8501 (dashboard Data Science).
Catatan: konfigurasi Docker ditulis mengikuti dokumentasi resmi tetapi **belum dijalankan** pada lingkungan pembuatan repo ini (tidak ada Docker daemon). Jalankan dan laporkan bila ada galat.

## B. Layanan gratis terpisah
| Bagian | Layanan contoh | Langkah ringkas |
|---|---|---|
| Database | Neon / Supabase (PostgreSQL gratis) | Buat proyek, salin connection string |
| API | Render / Railway (Web Service, root `backend`) | Build `npm ci`, start `node src/server.js`; set `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN` (URL frontend), `NODE_ENV=production`, `TRUST_PROXY=1`; jalankan `node scripts/migrate.js` lalu `node scripts/seed.js --reset` dari shell layanan |
| Frontend | Vercel / Netlify (root `frontend`) | Build `npm run build`, output `dist`; set `VITE_API_URL=https://URL-API/api/v1` |
| Dashboard DS | Streamlit Community Cloud | Pilih repo, file `data-science/dashboard/app.py`, `requirements.txt` di `data-science/` |

Lintas domain (frontend dan API di domain berbeda, mis. vercel.app dan onrender.com): set di API `COOKIE_SAMESITE=none`, `TRUST_PROXY=1`, dan `CORS_ORIGIN` ke URL frontend persis. Cookie `none` otomatis ikut flag `Secure`, jadi wajib HTTPS. Perlindungan CSRF tetap berjalan lewat header `X-Requested-With` dan daftar CORS. Jika bisa, lebih sederhana menaruh frontend dan `/api` di domain yang sama (seperti di jalur A).

Paket gratis biasanya "tidur" saat tidak dipakai. Buka sekali sebelum demo.
