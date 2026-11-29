# Data Science · RCMS Roemah Craft

Pipeline data, EDA, model prediksi persediaan, dan dashboard interaktif. **Data simulasi** (`data/raw/DATA_SIMULASI_README.md`).

## Urutan menjalankan
```bash
pip install -r requirements.txt
python src/sim/generate_sim_data.py data/raw/Roemah_Craft_Dataset_SIMULASI.xlsx   # (opsional) buat ulang data simulasi, seed 2028
python src/pipeline.py              # profiling, 16 aturan validasi, cleaning -> data/processed/*.csv + outputs/tables/01-06
python src/models.py                # latih dan bandingkan model -> outputs/tables/10-11, models/rcms_models.joblib
python src/export_predictions.py    # prediksi minggu depan -> outputs/predictions/ (dibaca API web)
python src/figures.py               # 11 figur -> outputs/figures/
python src/make_notebooks.py        # buat dan eksekusi 3 notebook
streamlit run dashboard/app.py      # dashboard (filter, KPI, unggah xlsx)
python -m pytest tests -q           # 14 tes
```

## Memakai data asli Roemah Craft
1. Letakkan `Roemah_Craft_Dataset.xlsx` (4 sheet: Product_Master, Sales_Transaction, Inventory_Movement, Financial_Transaction, kolom sama) di `data/raw/`.
2. `python src/pipeline.py data/raw/Roemah_Craft_Dataset.xlsx`. Jika ada aturan validasi yang GAGAL, periksa `outputs/tables/03_hasil_validasi.csv` sebelum lanjut.
3. Jalankan `models.py`, `export_predictions.py`, `figures.py`, `make_notebooks.py`. Seluruh angka akan mengikuti data asli.

## Isi
| Folder | Keterangan |
|---|---|
| `src/sim/` | generator data simulasi terkalibrasi (agregat sama dengan catatan notebook awal; diuji `tests/test_calibration.py`) |
| `src/pipeline.py` | profiling, validasi, cleaning, kamus data, rekonsiliasi |
| `src/features.py`, `src/models.py` | panel SKU x minggu, fitur, model, evaluasi |
| `notebooks/` | 01 profiling-validasi-cleaning, 02 EDA, 03 pemodelan (sudah dieksekusi) |
| `dashboard/app.py` | dashboard Streamlit tema pink |
| `outputs/` | tabel, figur, prediksi, tangkapan layar dashboard |

## Desain model (ringkas)
Unit analisis SKU x minggu (16 SKU terlacak, 52 minggu). Target 1: kebutuhan minggu depan (regresi). Target 2: stok akhir minggu depan <= minimum (klasifikasi). Split waktu: 12 minggu terakhir untuk uji, 8 minggu terakhir pada data latih untuk validasi pemilihan model dan ambang. Tiga set fitur dibandingkan (lag saja, + rolling dan penjualan, lengkap + stok/inbound) dan dua baseline sederhana. Hasil dan keterbatasan ada di notebook 03 dan paper.
