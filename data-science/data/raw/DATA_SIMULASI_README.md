# Dataset Simulasi Roemah Craft

`Roemah_Craft_Dataset_SIMULASI.xlsx` adalah **data simulasi**, bukan data transaksi asli UMKM.
Dibuat oleh `src/sim/generate_sim_data.py` (seed 2028) supaya pipeline, model, dan dashboard bisa dijalankan dan diuji.

- Skema 4 sheet sama dengan dataset asli: Product_Master, Sales_Transaction, Inventory_Movement, Financial_Transaction.
- Total agregat dikalibrasi ke angka yang tercatat di notebook awal (jumlah transaksi per bulan, status, kanal, metode bayar, saldo akhir Rp66.510.000, dll). Tes: `pytest tests/test_calibration.py`.
- Isi baris (tanggal, varian, harga per baris) dibangkitkan acak terkendali, jadi **hasil model/EDA di repo ini tidak boleh diklaim sebagai temuan data asli**.
- Dipakai ulang untuk data asli: letakkan `Roemah_Craft_Dataset.xlsx` di folder ini, lalu `python src/pipeline.py data/raw/Roemah_Craft_Dataset.xlsx`.
