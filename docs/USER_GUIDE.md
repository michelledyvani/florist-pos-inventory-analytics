# Panduan Pengguna

Akun demo (data simulasi): Owner `owner@roemahcraft.id` / `Owner#2026`. Kasir `kasir@roemahcraft.id` / `Kasir#2026`. **Ganti sebelum dipakai sungguhan.**

## Peran
| Menu | Admin/Kasir | Owner |
|---|:-:|:-:|
| Beranda, Kasir, Stok, Pembelian, Nota, Produk | ya | ya |
| Ubah harga produk, batalkan nota/refund | tidak | ya |
| Kas, Laporan, Analitik & Prediksi, Pengguna | tidak | ya |

## Tugas harian

**Menjual (Kasir).** Pilih kanal (Toko/Online) -> ketuk produk -> atur jumlah -> pilih metode bayar, isi diskon bila ada -> **Bayar**. Nota muncul dengan nomor. Stok bahan terpotong otomatis. Jika stok tidak cukup, muncul pesan berisi bahan yang kurang dan keranjang tetap ada. Aman diketuk dua kali: sistem hanya membuat satu nota.

**Belanja bahan (Pembelian).** Pilih item, jumlah, harga satuan -> **Simpan pembelian**. Stok bertambah dan kas berkurang otomatis.

**Cek stok (Stok).** Filter Habis/Menipis/Aman, cari nama atau SKU. **Sesuaikan** untuk opname (isi hitungan fisik), susut/rusak, atau pemakaian produksi. **Riwayat** menampilkan setiap pergerakan.

**Salah input nota (Nota, Owner).** Buka Detail -> **Batalkan nota** (stok kembali, kas dibalik) atau **Refund** (uang kembali, stok tidak kembali). Nota tidak bisa dihapus.

**Keuangan (Kas, Owner).** Pilih rentang tanggal untuk melihat pemasukan, pengeluaran, laba/rugi kas, dan saldo. Catat biaya (gaji, sewa, listrik, dll) lewat **Catat pengeluaran**.

**Laporan (Owner).** Unduh CSV penjualan, buku kas, atau stok untuk Excel/Google Sheets.

**Analitik & Prediksi (Owner).** Prediksi kebutuhan dan peluang stok menipis minggu depan dari tim Data Science. Gunakan sebagai bantuan, bukan kepastian.

## Batasan sistem
- Laba/rugi hanya berbasis kas, belum memuat HPP per produk.
- Prediksi saat ini dilatih dari **data simulasi**. Setelah data asli Roemah Craft dimasukkan, latih ulang (lihat `data-science/README.md`).
- Tidak mencakup DP/piutang, marketplace, QRIS/bank otomatis, jadwal sewa/dekorasi, dan multi-cabang.
- Resep bahan pada data demo hanyalah contoh. Owner perlu menyesuaikannya (menu API `PUT /items/:id/components`).
