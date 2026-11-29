# RCMS · Roemah Craft Management System 🌸

Sistem internal pengelolaan persediaan dan pencatatan keuangan sederhana untuk **Roemah Craft** (Bekasi): kasir/POS, stok bahan, pembelian, buku kas, laporan, serta analitik dan prediksi stok. Capstone Asah 2026 (led by Dicoding, supported by GoTo), tim **A26-CS157**. Pembagian kerja: **Full-Stack** (`backend/`, `frontend/`) dan **Data Science** (`data-science/`).

> **Penting: data.** Semua angka dan model di repo ini berasal dari **dataset simulasi** (lihat `data-science/data/raw/DATA_SIMULASI_README.md`), bukan transaksi asli UMKM. Untuk data asli, ganti file sumber lalu jalankan ulang pipeline (langkah ada di `data-science/README.md`).

| Kasir (POS) | Dashboard Owner | Analitik & Prediksi |
|---|---|---|
| ![Kasir](docs/screenshots/03_kasir.png) | ![Dashboard](docs/screenshots/02_dashboard_owner.png) | ![Analitik](docs/screenshots/10_analitik.png) |

## Isi repositori
```
backend/       API Node 22 + Express 5 + PostgreSQL 16 (34 endpoint), skema, seed, 36 tes
frontend/      React + Vite + Tailwind + Recharts, tema pink-lavender, responsif 360 px
data-science/  pipeline data, simulasi, 3 notebook, model, dashboard Streamlit, 14 tes
e2e/           uji end-to-end Chrome (25 skenario) + perbandingan hitungan manual vs sistem
docs/          arsitektur+ERD, API, panduan pengguna, laporan uji, deploy, panduan Git, keterkaitan plan
paper/         naskah AICOMS (.docx) dan gambarnya
```

## Menjalankan di komputer (tanpa Docker)
Prasyarat: Node 22, PostgreSQL 16, Python 3.12+.
```bash
# 1. Database
createdb -U postgres rcms                      # atau: psql -U postgres -c "CREATE DATABASE rcms"
cp .env.example .env                           # sesuaikan DATABASE_URL dan JWT_SECRET

# 2. Backend (terminal 1)
cd backend && npm ci
export DATABASE_URL=postgres://postgres:PASSWORD@localhost:5432/rcms JWT_SECRET=isi-acak-panjang
npm run db:migrate && npm run db:seed -- --reset   # isi data simulasi + 2 akun demo
npm start                                      # http://localhost:4000/api/v1/health

# 3. Frontend (terminal 2)
cd frontend && npm ci && npm run dev           # http://localhost:5173

# 4. Dashboard Data Science (terminal 3)
cd data-science && pip install -r requirements.txt
streamlit run dashboard/app.py                 # http://localhost:8501
```
Akun demo: `owner@roemahcraft.id` / `Owner#2026`, `kasir@roemahcraft.id` / `Kasir#2026` (ganti untuk penggunaan nyata).

Dengan Docker: `docker compose up --build` (lihat `docs/DEPLOY.md`, jalur ini belum dijalankan di lingkungan pembuatan).

## Menjalankan tes
```bash
cd backend && npm test                                  # 36 tes (butuh PostgreSQL; memakai DB rcms_test)
cd frontend && npm test                                 # 6 tes
cd data-science && python -m pytest tests -q            # 14 tes
python e2e/run_e2e.py && python e2e/manual_check.py     # E2E + manual vs sistem (butuh backend & frontend berjalan)
```

## Fitur
- **Kasir/POS**: dua kanal (Toko/Online), diskon, metode bayar, nota. Stok bahan terpotong otomatis memakai resep. Aman dari klik ganda (idempotensi) dan dari penjualan bersamaan (penguncian baris).
- **Stok**: status HABIS/MENIPIS/AMAN, opname, susut, pemakaian, riwayat pergerakan tidak bisa diubah (append-only).
- **Pembelian dan Buku Kas**: pembelian otomatis menambah stok dan mencatat kas. Pembatalan nota membalik stok dan kas lewat baris pembalik.
- **Laporan**: ringkasan + unduhan CSV (penjualan, kas, stok).
- **Analitik & Prediksi**: prediksi kebutuhan dan peluang stok menipis minggu depan, perbandingan model, laporan kualitas data.
- **Keamanan**: password scrypt, JWT HttpOnly 8 jam, RBAC Owner/Admin, validasi zod, perlindungan CSRF, pembatas login.

## Batasan (sesuai use case)
Laba/rugi berbasis kas (bukan HPP/akuntansi penuh). Tidak ada DP/piutang, integrasi marketplace/QRIS/bank, jadwal sewa/dekorasi, maupun multi-cabang. Detail: `docs/ARCHITECTURE.md`, `docs/USER_GUIDE.md`.

## Dokumen
[Arsitektur & ERD](docs/ARCHITECTURE.md) · [API](docs/API.md) · [Panduan pengguna](docs/USER_GUIDE.md) · [Laporan uji](docs/TEST_REPORT.md) · [Deploy](docs/DEPLOY.md) · [Panduan Git](docs/GIT_GUIDE.md) 
