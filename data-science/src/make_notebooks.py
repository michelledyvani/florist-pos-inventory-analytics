"""Membuat & mengeksekusi 3 notebook terdokumentasi. Jalankan: python src/make_notebooks.py"""
import nbformat as nbf, pathlib
from nbconvert.preprocessors import ExecutePreprocessor
ROOT = pathlib.Path(__file__).resolve().parents[1]; NB = ROOT / "notebooks"; NB.mkdir(exist_ok=True)
md, code = nbf.v4.new_markdown_cell, nbf.v4.new_code_cell
SETUP = code("import sys, pathlib; sys.path.insert(0, str(pathlib.Path.cwd().parent / 'src'))\nimport pandas as pd, numpy as np, json\nfrom IPython.display import Image, display\npd.set_option('display.width', 160); pd.set_option('display.max_columns', 30)\nROOT = pathlib.Path.cwd().parent; T = ROOT / 'outputs/tables'; F = ROOT / 'outputs/figures'")
NOTE = md("> **Catatan data:** notebook ini berjalan di atas *dataset simulasi* (`data/raw/DATA_SIMULASI_README.md`). Angka di sini adalah hasil simulasi, bukan temuan transaksi asli Roemah Craft. Untuk data asli, ganti file sumber di `src/pipeline.py`.")
def make(name, cells):
    nb = nbf.v4.new_notebook(); nb.cells = cells; nb.metadata["kernelspec"] = {"name": "python3", "display_name": "Python 3", "language": "python"}
    ExecutePreprocessor(timeout=600, kernel_name="python3").preprocess(nb, {"metadata": {"path": str(NB)}}); nbf.write(nb, NB / name)

make("01_profiling_cleaning_validasi.ipynb", [md("# 01 · Profiling, Validasi, dan Cleaning Data\nTujuan: memastikan 4 sheet Roemah Craft layak dipakai (ID unik, stok konsisten, saldo kas cocok) sebelum dianalisis."), NOTE, SETUP,
 md("## 1. Muat data mentah dan profil dataset"), code("import pipeline as P\nraw = P.load_raw()\nP.profile(raw)"),
 md("## 2. Profil kolom (tipe, jumlah unik, nilai kosong)"), code("P.column_profile(raw).query('kosong > 0')"),
 md("Nilai kosong hanya ada di `reference_id` transaksi keuangan: gaji, sewa, listrik, internet, iklan, transport, biaya lain, dan modal awal. Ini struktural (memang tidak punya rujukan), jadi **tidak diimputasi**, hanya ditandai `TANPA_REFERENSI`."),
 md("## 3. Validasi aturan bisnis (16 aturan)"), code("val = P.validate(raw); val"),
 code("print(val.status.value_counts().to_dict())"),
 md("## 4. Cleaning dan log tindakan"), code("clean, log = P.clean(raw); log[log.terdampak > 0]"),
 md("## 5. Rekonsiliasi angka akhir"), code("pd.read_csv(T / '05_rekonsiliasi.csv')"),
 md("Selisih 0 berarti saldo kas akhir dan stok akhir cocok dengan hitung ulang dari transaksi."),
 md("## 6. Kamus data"), code("pd.read_csv(T / '06_kamus_data.csv').groupby('dataset').size()")])

make("02_eda.ipynb", [md("# 02 · Exploratory Data Analysis"), NOTE, SETUP,
 md("## Penjualan"), code("display(Image(F / 'fig01_penjualan_bulanan.png')); display(Image(F / 'fig03_top_produk.png'))"),
 md("Kuantitas terjual memuncak pada Maret, Desember, dan Februari (data simulasi, mengikuti pola bulanan dari catatan awal), jadi fitur waktu dan penjualan layak dicoba di model."),
 md("## Kanal dan metode bayar"), code("display(Image(F / 'fig04_kanal_pembayaran.png'))"),
 md("## Keuangan"), code("display(Image(F / 'fig02_arus_kas.png')); display(Image(F / 'fig05_pengeluaran.png'))"),
 code("fin = pd.read_csv(ROOT / 'data/processed/financial_transaction_clean.csv', parse_dates=['date'])\nop = fin[fin.is_operational]\nprint('Pemasukan Rp', f'{op[op.transaction_type==\"Income\"].amount.sum():,.0f}'); print('Pengeluaran Rp', f'{op[op.transaction_type==\"Expense\"].amount.sum():,.0f}'); print('Laba/rugi kas Rp', f'{op.cash_change.sum():,.0f}'); print('Saldo akhir Rp', f'{fin.cash_change.sum():,.0f}')"),
 md("## Stok"), code("display(Image(F / 'fig06_stok_vs_minimum.png')); display(Image(F / 'fig07_heatmap_stok.png'))"),
 code("from features import build_panel\nP = build_panel(); P.groupby('sku').agg(minggu_risiko=('target_risk', 'sum'), rata_permintaan=('demand', 'mean')).round(1).sort_values('minggu_risiko', ascending=False)")])

make("03_modeling.ipynb", [md("# 03 · Pemodelan: Peramalan Kebutuhan dan Risiko Stok Menipis"), NOTE, SETUP,
 md("## Desain\n- Unit: SKU × minggu (16 SKU terlacak × 52 minggu).\n- Target 1 (regresi): kebutuhan (penjualan + pemakaian) minggu depan.\n- Target 2 (klasifikasi): stok akhir minggu depan ≤ stok minimum.\n- Split berdasarkan waktu: 12 minggu terakhir = uji; 8 minggu terakhir pada data latih = validasi untuk memilih model dan ambang. Tidak ada pengacakan, jadi tidak ada kebocoran masa depan."),
 code("import models as M\nR, C, info, _ = M.main(); print(json.dumps(info, indent=1, ensure_ascii=False))"),
 md("## Peramalan: perbandingan model dan fitur\nA = lag saja, B = + rolling dan penjualan, C = lengkap (+ stok, inbound, bulan). Baris hijau di grafik = baseline tanpa model."), code("R"), code("display(Image(F / 'fig09_perbandingan_mae.png')); display(Image(F / 'fig08_aktual_vs_prediksi.png'))"),
 md("## Risiko stok menipis"), code("C"), code("display(Image(F / 'fig10_kurva_risiko.png')); display(Image(F / 'fig11_fitur_penting.png'))"),
 md("## Pembacaan hasil\nHasil dibaca dari tabel di atas (angka tidak ditulis ulang di sini agar tidak berbeda dari hasil eksekusi). Keterbatasan: data simulasi, 12 minggu uji, dan hanya 28 kejadian positif pada data uji.")])
print("notebook selesai")
