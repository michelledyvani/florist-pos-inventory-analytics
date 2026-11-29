# Laporan Pengujian

Semua angka di bawah berasal dari eksekusi nyata pada data simulasi (lihat `data-science/data/raw/DATA_SIMULASI_README.md`). Tanggal uji: 23 Nov 2026. Lingkungan: Node 22, PostgreSQL 16, Python 3.13, Chrome headless.

## Ringkasan
| Lapisan | Perangkat | Jumlah | Hasil |
|---|---|---:|---|
| Backend (API + DB) | `node --test`, server nyata + PostgreSQL | 36 tes | 36 lulus |
| Frontend (komponen/utilitas) | Vitest + Testing Library | 6 tes | 6 lulus |
| Data Science | pytest | 14 tes | 14 lulus |
| End-to-end | Playwright + Chrome headless | 25 skenario | 25 lulus |
| Hitungan manual vs sistem | `e2e/manual_check.py` | 25 pembandingan | 25 sama (selisih Rp0) |

Perintah ulang: `cd backend && npm test`, `cd frontend && npm test`, `cd data-science && python -m pytest tests -q`, `python e2e/run_e2e.py`, `python e2e/manual_check.py`.

## Skenario penting (backend)
Transaksi atomik (stok + riwayat + kas), resep bahan, idempotensi (kunci sama = 409, termasuk 5 request identik paralel = 1 nota), stok tidak cukup = rollback total, **8 penjualan paralel untuk stok 3 = tepat 3 berhasil dan stok akhir 0**, pembatalan/refund, trigger append-only (UPDATE/DELETE ditolak), RBAC, pembatas login, CSRF, validasi input, ekspor CSV (termasuk perlindungan formula injection), status stok HABIS/MENIPIS/AMAN.

## Hitungan manual vs sistem
Sumber manual: file xlsx mentah dihitung ulang dengan pandas, tidak lewat database. Sistem: API `/finance/summary`. Enam periode (seluruh periode, satu bulan, bulan puncak, tiga bulan, satu hari, enam bulan) x empat ukuran (pemasukan, pengeluaran, laba/rugi, saldo) + konsistensi stok 16 item: **25 dari 25 sama**. Rincian: [`hasil_manual_vs_sistem.csv`](hasil_manual_vs_sistem.csv).

## Responsivitas dan antarmuka
10 halaman diuji pada layar 360 px: tidak ada overflow horizontal. Tidak ada galat JavaScript tak terduga di konsol. Setiap aksi simpan memiliki status "Menyimpan...", notifikasi berhasil, dan pesan gagal yang jelas. Tangkapan layar: [`screenshots/`](screenshots/).

## Kinerja (API lokal, 1 mesin, data simulasi: 1.303 nota, 1.997 catatan kas)
| Operasi | n | median (ms) | p95 (ms) |
|---|---:|---:|---:|
| GET /dashboard | 30 | 11,8 | 17,2 |
| GET /items | 30 | 3,0 | 5,1 |
| GET /finance/summary | 30 | 6,7 | 9,7 |
| GET /sales (halaman 1) | 30 | 4,2 | 5,9 |
| GET /reports/sales (1.303 baris) | 30 | 7,9 | 14,4 |
| POST /sales (berurutan, 1 item) | 100 | 4,6 | 8,2 |
| 50 GET /dashboard paralel | 50 | 304,2 | 320,0 |

Seratus penjualan berurutan: 100 berhasil. Ini ukuran pada satu mesin pengembangan tanpa jaringan; bukan jaminan di server hosting gratis. Ulangi dengan `node backend/scripts/bench.js`.


