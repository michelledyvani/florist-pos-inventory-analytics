# Dokumentasi API v1

Dasar URL: `/api/v1`. Autentikasi: cookie HttpOnly `rcms_token` (diset saat login). Semua request yang mengubah data wajib membawa header `X-Requested-With: rcms`. Endpoint yang membuat transaksi wajib membawa `Idempotency-Key` (8–100 karakter); mengirim ulang kunci yang sama menghasilkan `409 DUPLICATE_SUBMISSION`.

Format error: `{ "error": { "code": "...", "message": "...", "details": ... } }`.

Total: **34 endpoint**.

| Metode | Path | Akses | Fungsi |
|---|---|---|---|
| POST | `/auth/login` | publik | Masuk, memasang cookie HttpOnly 8 jam; maks 5 gagal/15 menit |
| POST | `/auth/logout` | publik | Keluar |
| GET | `/auth/me` | publik | Cek sesi (user atau null) |
| GET | `/users` | Owner saja | Daftar pengguna |
| POST | `/users` | Owner saja | Tambah pengguna (owner/admin) |
| PATCH | `/users/:id` | Owner saja | Ubah nama/peran/status/kata sandi |
| GET | `/items` | Owner & Admin | Daftar item; filter q, kind, status (HABIS/MENIPIS/AMAN), tracked |
| GET | `/items/:id` | Owner & Admin | Detail item + resep bahan |
| POST | `/items` | Owner & Admin | Tambah item (stok awal tercatat sebagai pergerakan) |
| PATCH | `/items/:id` | Owner & Admin (harga: Owner) | Ubah harga (owner) / nama / stok minimum |
| PUT | `/items/:id/components` | Owner saja | Atur resep bahan (owner) |
| POST | `/sales` | Owner & Admin | Buat nota: stok+riwayat+kas dalam satu transaksi. Wajib header Idempotency-Key |
| GET | `/sales` | Owner & Admin | Riwayat nota (filter tanggal/status/kanal, paginasi) |
| GET | `/sales/:id` | Owner & Admin | Detail nota |
| POST | `/sales/:id/void` | Owner saja | Batalkan (stok kembali, kas dibalik) atau refund. Owner |
| POST | `/purchases` | Owner & Admin | Catat pembelian: stok masuk + kas keluar. Wajib Idempotency-Key |
| GET | `/purchases` | Owner & Admin | Daftar pembelian |
| GET | `/purchases/:id` | Owner & Admin | Detail pembelian |
| GET | `/stock/movements` | Owner & Admin | Riwayat pergerakan stok (filter item/sumber/tanggal) |
| POST | `/stock/adjustments` | Owner & Admin | Opname / susut / pemakaian. Wajib Idempotency-Key |
| GET | `/finance/summary` | Owner saja | Pemasukan, pengeluaran, laba/rugi, saldo, per kategori, per bulan |
| GET | `/finance/categories` | Owner saja | Kategori yang diizinkan |
| GET | `/finance/entries` | Owner saja | Buku kas (filter, paginasi) |
| POST | `/finance/expenses` | Owner saja | Catat pengeluaran (Idempotency-Key) |
| POST | `/finance/incomes` | Owner saja | Catat pemasukan non-penjualan (Idempotency-Key) |
| POST | `/finance/capital` | Owner saja | Catat modal awal (hanya sekali) |
| GET | `/reports/sales` | Owner saja | Ringkasan penjualan atau CSV (format=csv) |
| GET | `/reports/stock` | Owner saja | Laporan stok JSON/CSV |
| GET | `/reports/cashbook` | Owner saja | Ringkasan kas atau CSV |
| GET | `/dashboard` | Owner & Admin | KPI hari ini, omzet 30 hari, terlaris, stok perhatian (keuangan hanya owner) |
| GET | `/analytics/predictions` | Owner saja | Prediksi minggu depan dari Data Science |
| GET | `/analytics/model-info` | Owner saja | Perbandingan model dan info split |
| GET | `/analytics/data-quality` | Owner saja | Laporan validasi kualitas data |
| GET | `/health` | publik | Cek hidup API + database |

## Kode error utama

| Kode | HTTP | Arti |
|---|---|---|
| UNAUTHENTICATED | 401 | Belum login / sesi habis |
| FORBIDDEN | 403 | Peran tidak cukup |
| CSRF_BLOCKED | 403 | Header X-Requested-With hilang |
| BAD_REQUEST | 400 | Input tidak valid (lihat `details`) |
| NOT_FOUND | 404 | Data tidak ada |
| INSUFFICIENT_STOCK | 409 | Stok tidak cukup (daftar item di `details`) |
| DUPLICATE_SUBMISSION | 409 | Idempotency-Key sudah dipakai |
| ALREADY_VOIDED | 409 | Nota sudah dibatalkan/refund |
| APPEND_ONLY | 409 | Percobaan ubah/hapus data append-only |
| TOO_MANY_ATTEMPTS | 429 | Terlalu banyak login gagal |
| ANALYTICS_NOT_AVAILABLE | 404 | Keluaran Data Science belum dibuat |
