# Arsitektur dan Desain Data

## Gambaran sistem

```mermaid
flowchart LR
  U[Admin/Kasir & Owner<br/>browser / HP] -->|HTTPS| W[Frontend<br/>React + Vite + Tailwind]
  W -->|REST /api/v1<br/>cookie HttpOnly| A[Backend<br/>Node 22 + Express 5]
  A -->|SQL, transaksi| D[(PostgreSQL 16)]
  DS[Data Science<br/>pandas + scikit-learn] -->|prediksi JSON/CSV<br/>read-only| A
  DS --> ST[Dashboard Streamlit]
  W -. tautan .-> ST
  SIM[(Data simulasi .xlsx)] --> DS
  DS -->|CSV bersih| SEED[seed.js] --> D
```

Alur utama: Kasir membuat nota -> server mengunci baris item (`SELECT ... FOR UPDATE`), memotong stok (termasuk bahan resep), mencatat riwayat stok, dan mencatat kas **dalam satu transaksi** -> jika satu langkah gagal, semuanya dibatalkan.

## ERD

```mermaid
erDiagram
  users ||--o{ sales : membuat
  items ||--o{ sale_items : dijual
  sales ||--|{ sale_items : berisi
  items ||--o{ item_components : resep
  items ||--o{ item_components : bahan
  items ||--o{ stock_movements : riwayat
  purchases ||--|{ purchase_items : berisi
  items ||--o{ purchase_items : dibeli
  cash_entries ||--o| cash_entries : membalik
  users ||--o{ submission_keys : memiliki
  items { int id PK  text sku UK  text kind  bigint sell_price_pos  int stock  int min_stock }
  sales { int id PK  text invoice_no UK  text status  bigint total }
  stock_movements { bigint id PK  int item_id FK  int qty  int stock_before  int stock_after  text source }
  cash_entries { bigint id PK  text entry_type  text category  bigint amount  bigint reverses_id FK }
  submission_keys { text key PK  int user_id PK  jsonb response }
```

10 tabel: `users, items, item_components, sales, sale_items, purchases, purchase_items, stock_movements, cash_entries, submission_keys` (+ 2 sequence nomor nota/PO). Skema lengkap: [`backend/db/schema.sql`](../backend/db/schema.sql).

## Keputusan desain penting

| Keputusan | Alasan | Bukti uji |
|---|---|---|
| Nominal `BIGINT` rupiah | Hindari galat pembulatan desimal | uji ringkasan keuangan = hitungan manual |
| Riwayat stok & buku kas append-only (trigger DB) | Jejak audit tidak bisa diubah, bahkan lewat SQL langsung | `pos.test.js` "append-only" |
| Pembatalan = baris pembalik, bukan hapus | Selisih bisa ditelusuri | uji pembatalan: saldo tidak berubah |
| `Idempotency-Key` + tabel `submission_keys` | Klik ganda / kirim ulang tidak menggandakan transaksi | uji idempotensi + E2E klik Bayar 2x |
| `SELECT ... FOR UPDATE` urut id | Dua kasir tidak bisa menjual stok yang sama; tanpa deadlock | uji 8 penjualan paralel untuk stok 3 |
| Resep bahan (`item_components`) | Stok bahan terpotong otomatis saat produk terjual | uji penjualan buket |
| Saldo = modal + pemasukan - pengeluaran | Sesuai use case (basis kas, tanpa HPP); modal bukan pemasukan | uji `saldo = 20.000.000 + laba/rugi` |
| JWT di cookie HttpOnly + header `X-Requested-With` | Mengurangi risiko XSS mencuri token dan CSRF | uji auth & CSRF |
| Password `scrypt` + salt | Tidak menyimpan kata sandi asli | uji hash |
| Keluaran Data Science dibaca read-only | Pemisahan tanggung jawab tim DS dan FS | uji analitik |

## Aturan bisnis (sesuai use case)

- Status stok: `HABIS` bila stok = 0, `MENIPIS` bila stok <= minimum, selain itu `AMAN`.
- Pembatalan nota mengembalikan stok dan membalik kas. Refund hanya mengembalikan uang (stok tidak kembali).
- Laba/rugi = pemasukan - pengeluaran (basis kas). **Bukan** HPP dan bukan akuntansi penuh.
- Di luar cakupan: HPP otomatis, akuntansi lengkap, DP/piutang, integrasi marketplace/QRIS/bank, jadwal sewa/dekorasi, multi-cabang.
