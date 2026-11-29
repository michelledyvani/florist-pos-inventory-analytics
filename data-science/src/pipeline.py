"""Pipeline data RCMS: muat -> profiling -> validasi -> cleaning -> data mart -> data dictionary.
Jalankan:  python src/pipeline.py [path_dataset.xlsx]   (default: dataset simulasi)"""
import sys, json, pathlib, re
import numpy as np, pandas as pd

ROOT = pathlib.Path(__file__).resolve().parents[1]
RAW = ROOT / "data/raw/Roemah_Craft_Dataset_SIMULASI.xlsx"
OUT_T, OUT_P = ROOT / "outputs/tables", ROOT / "data/processed"
SHEETS = ["Product_Master", "Sales_Transaction", "Inventory_Movement", "Financial_Transaction"]
KEY = {"Product_Master": "product_id", "Sales_Transaction": "transaction_id", "Inventory_Movement": "movement_id", "Financial_Transaction": "transaction_id"}

def load_raw(path=RAW):
    x = pd.ExcelFile(path); return {s: pd.read_excel(x, s) for s in SHEETS}

def profile(dfs):
    rows = []
    for n, d in dfs.items():
        rows.append(dict(dataset=n, baris=len(d), kolom=d.shape[1], nilai_kosong=int(d.isna().sum().sum()),
                         baris_duplikat=int(d.duplicated().sum()), id_duplikat=int(d[KEY[n]].duplicated().sum()),
                         memori_kb=round(d.memory_usage(deep=True).sum() / 1024, 1)))
    return pd.DataFrame(rows)

def column_profile(dfs):
    out = []
    for n, d in dfs.items():
        for c in d.columns:
            out.append(dict(dataset=n, kolom=c, tipe=str(d[c].dtype), unik=int(d[c].nunique()), kosong=int(d[c].isna().sum()),
                            kosong_persen=round(100 * d[c].isna().mean(), 2)))
    return pd.DataFrame(out)

def validate(dfs):
    """Aturan validasi (lulus/gagal). Setiap aturan = satu baris laporan."""
    p, s, i, f = (dfs[k] for k in SHEETS); R = []
    def chk(kode, desk, gagal, total=None):
        R.append(dict(kode=kode, aturan=desk, dicek=int(total if total is not None else 0), pelanggaran=int(gagal), status="LULUS" if gagal == 0 else "GAGAL"))
    chk("V01", "ID unik di setiap sheet", sum(int(dfs[n][KEY[n]].duplicated().sum()) for n in SHEETS), sum(len(dfs[n]) for n in SHEETS))
    chk("V02", "SKU penjualan terdaftar di master produk", int((~s.sku.isin(p.sku)).sum()), len(s))
    chk("V03", "SKU pergerakan stok terdaftar di master produk", int((~i.sku.isin(p.sku)).sum()), len(i))
    chk("V04", "stok_sebelum + kuantitas = stok_sesudah", int((i.stock_before + i.quantity != i.stock_after).sum()), len(i))
    chk("V05", "stok_sesudah tidak negatif", int((i.stock_after < 0).sum()), len(i))
    chk("V06", "arah kuantitas sesuai jenis (In > 0, Out < 0)", int((((i.movement_type == "Stock In") & (i.quantity <= 0)) | ((i.movement_type == "Stock Out") & (i.quantity >= 0))).sum()), len(i))
    chk("V07", "pergerakan 'Penjualan' merujuk transaksi penjualan yang ada", int((i[i.source == "Penjualan"].reference_id.isin(s.transaction_id) == False).sum()), int((i.source == "Penjualan").sum()))
    chk("V08", "nominal keuangan > 0", int((f.amount <= 0).sum()), len(f))
    chk("V09", "pasangan jenis-kategori konsisten (satu kategori satu jenis)", int((f.groupby("category").transaction_type.nunique() > 1).sum()), f.category.nunique())
    sign = f.transaction_type.map({"Income": 1, "Initial Capital": 1, "Expense": -1}); fs = f.sort_values(["date", "transaction_id"])
    sg = fs.transaction_type.map({"Income": 1, "Initial Capital": 1, "Expense": -1})
    chk("V10", "saldo berjalan = akumulasi (modal + pemasukan - pengeluaran)", int(((sg * fs.amount).cumsum() != fs.cash_balance).sum()), len(f))
    inc = f[f.transaction_type == "Income"]
    chk("V11", "pemasukan merujuk transaksi penjualan yang ada", int((~inc.reference_id.isin(s.transaction_id)).sum()), len(inc))
    chk("V12", "pembelian (PO) di keuangan punya stok masuk dengan nomor PO sama",
        int((~f[f.category.isin(["Pembelian Bahan Baku", "Pembelian Barang Dagang"])].reference_id.isin(i[i.source == "Pembelian"].reference_id)).sum()),
        int(f.category.isin(["Pembelian Bahan Baku", "Pembelian Barang Dagang"]).sum()))
    chk("V13", "modal awal tepat satu transaksi dan bukan pemasukan", abs(int((f.transaction_type == "Initial Capital").sum()) - 1), 1)
    chk("V14", "kolom wajib tidak kosong (kecuali reference_id biaya tetap)", int(f.drop(columns="reference_id").isna().sum().sum() + s.isna().sum().sum() + i.isna().sum().sum() + p.isna().sum().sum()), 0)
    refund = f[f.category == "Refund Pelanggan"]; st = s.set_index("transaction_id").transaction_status
    chk("V15", "refund merujuk transaksi berstatus Refunded", int((refund.reference_id.map(st) != "Refunded").sum()), len(refund))
    chk("V16", "tanggal dalam rentang pengamatan", int(((f.date < "2025-09-01") | (f.date > "2026-08-31")).sum()), len(f))
    return pd.DataFrame(R)

def _norm(s):
    return s.astype("string").str.strip().str.replace(r"\s+", " ", regex=True)

def clean(dfs):
    """Return (dict dataframe bersih, log tindakan). Tiap langkah mencatat jumlah baris/sel yang terdampak."""
    log = []; out = {}
    def rec(ds, langkah, n, ket=""): log.append(dict(dataset=ds, langkah=langkah, terdampak=int(n), keterangan=ket))
    for name, d in dfs.items():
        d = d.copy(); d.columns = [re.sub(r"[^a-z0-9]+", "_", c.strip().lower()).strip("_") for c in d.columns]
        for c in d.select_dtypes(["object", "string"]).columns:
            before = d[c].astype("string"); d[c] = _norm(d[c]); rec(name, f"trim spasi kolom {c}", (before.fillna("") != d[c].fillna("")).sum())
        n0 = len(d); d = d.drop_duplicates(); rec(name, "hapus baris duplikat", n0 - len(d))
        key = KEY[name]; n0 = len(d); d = d.drop_duplicates(key); rec(name, f"hapus ID duplikat ({key})", n0 - len(d))
        if "date" in d: d["date"] = pd.to_datetime(d["date"], errors="coerce"); rec(name, "ubah date ke datetime (gagal parse = kosong)", d["date"].isna().sum())
        out[name] = d
    p, s, i, f = (out[k] for k in SHEETS)
    p["track_inventory"] = p.track_inventory.str.lower().eq("yes").astype(bool); s["track_inventory"] = s.track_inventory.str.lower().eq("yes").astype(bool)
    rec("Product_Master", "track_inventory -> boolean", len(p)); rec("Sales_Transaction", "track_inventory -> boolean", len(s))
    # kategori konsisten: huruf judul, & tetap
    for d, c in [(f, "category"), (f, "payment_method"), (s, "sales_channel"), (s, "transaction_status"), (i, "source")]:
        b = d[c].copy(); d[c] = d[c].str.replace(r"\s*&\s*", " & ", regex=True); rec("-", f"samakan penulisan {c}", (b != d[c]).sum())
    # reference_id kosong = biaya tetap bulanan/modal (struktural). Tidak diimputasi, diberi penanda.
    f["has_reference"] = f.reference_id.notna(); rec("Financial_Transaction", "tandai reference_id kosong (struktural, tidak diimputasi)", (~f.has_reference).sum(), "gaji, sewa, listrik, internet, iklan, transport, biaya lain, modal awal")
    f["reference_id"] = f.reference_id.fillna("TANPA_REFERENSI")
    # fitur turunan
    for d, nm in [(s, "Sales_Transaction"), (i, "Inventory_Movement"), (f, "Financial_Transaction")]:
        d["month"] = d.date.dt.to_period("M").astype(str); d["week_start"] = d.date.dt.to_period("W-SUN").dt.start_time; d["dow"] = d.date.dt.dayofweek; d["is_weekend"] = d.dow >= 5
        rec(nm, "tambah fitur kalender (month, week_start, dow, is_weekend)", len(d))
    s["net_amount"] = s.unit_price_applied * s.sales_qty - s.discount; s["has_discount"] = s.discount > 0
    s["gross_margin_est"] = s.net_amount - s.buy_price * s.sales_qty
    f["cash_change"] = f.transaction_type.map({"Income": 1, "Initial Capital": 1, "Expense": -1}) * f.amount
    f["is_operational"] = f.transaction_type != "Initial Capital"
    i["abs_qty"] = i.quantity.abs()
    # penanda outlier IQR (ditandai, tidak dibuang)
    for d, c, nm in [(s, "net_amount", "Sales_Transaction"), (f, "amount", "Financial_Transaction")]:
        q1, q3 = d[c].quantile([.25, .75]); lim = q3 + 3 * (q3 - q1); d[f"outlier_{c}"] = d[c] > lim; rec(nm, f"tandai outlier IQR x3 pada {c}", d[f"outlier_{c}"].sum(), "ditandai, tidak dihapus")
    return out, pd.DataFrame(log)

DICT = {
 "Product_Master": {"product_id": "ID produk", "product": "Nama produk induk", "variant": "Varian/ukuran", "sku": "Kode SKU (kunci ke sheet lain)", "group": "Kelompok produk", "sales_qty": "Total kuantitas terjual selama periode", "track_inventory": "Stok dilacak? (boolean setelah cleaning)", "buy_price": "Harga beli/modal per unit (Rp)", "subtotal_buy_price": "Total nilai beli = qty terjual x harga beli", "sell_price_online": "Harga jual online (Rp)", "subtotal_sell_price_online": "Total nilai jual kanal online", "sell_price_pos": "Harga jual POS (Rp)", "subtotal_sell_price_pos": "Total nilai jual kanal POS", "unit": "Satuan", "opening_stock": "Stok awal periode", "current_stock": "Stok akhir periode", "minimum_stock": "Batas stok minimum", "product_status": "Status produk (Active/Inactive)"},
 "Sales_Transaction": {"transaction_id": "ID transaksi penjualan", "date": "Tanggal transaksi", "product": "Nama produk", "variant": "Varian", "sku": "SKU terjual", "group": "Kelompok produk", "sales_qty": "Jumlah terjual", "track_inventory": "Stok dilacak? (boolean)", "buy_price": "Harga beli per unit (Rp)", "subtotal_buy_price": "Harga beli x qty", "sell_price_online": "Harga daftar online", "subtotal_sell_price_online": "Harga daftar online x qty", "sell_price_pos": "Harga daftar POS", "subtotal_sell_price_pos": "Harga daftar POS x qty", "sales_channel": "POS atau Online", "unit_price_applied": "Harga satuan yang dipakai (Rp)", "discount": "Diskon (Rp)", "promotion_flag": "Penanda promosi", "transaction_status": "Completed / Cancelled / Refunded", "month": "Bulan (YYYY-MM) - turunan", "week_start": "Awal minggu (Senin) - turunan", "dow": "Hari dalam minggu, 0=Senin - turunan", "is_weekend": "Akhir pekan? - turunan", "net_amount": "Nilai bersih = harga x qty - diskon - turunan", "has_discount": "Ada diskon? - turunan", "gross_margin_est": "Estimasi margin kotor = net - harga beli x qty (bukan HPP resmi) - turunan", "outlier_net_amount": "Penanda outlier IQR x3 - turunan"},
 "Inventory_Movement": {"movement_id": "ID pergerakan stok", "date": "Tanggal", "sku": "SKU", "product": "Nama produk", "movement_type": "Stock In / Stock Out / Adjustment", "quantity": "Jumlah bertanda (+masuk, -keluar)", "stock_before": "Stok sebelum", "stock_after": "Stok sesudah", "unit": "Satuan", "source": "Pembelian / Penjualan / Pemakaian Produksi / Susut/Rusak / Stok Opname", "notes": "Catatan", "reference_id": "Nomor PO, ID transaksi, atau ID penyesuaian", "month": "Bulan - turunan", "week_start": "Awal minggu - turunan", "dow": "Hari dalam minggu - turunan", "is_weekend": "Akhir pekan? - turunan", "abs_qty": "Nilai absolut quantity - turunan"},
 "Financial_Transaction": {"transaction_id": "ID transaksi keuangan", "date": "Tanggal", "transaction_type": "Income / Expense / Initial Capital", "category": "Kategori keuangan", "amount": "Nominal (Rp)", "description": "Keterangan", "payment_method": "Metode bayar", "reference_id": "Rujukan ke penjualan/PO; TANPA_REFERENSI untuk biaya tetap & modal", "cash_balance": "Saldo kas berjalan", "has_reference": "Punya rujukan? - turunan", "month": "Bulan - turunan", "week_start": "Awal minggu - turunan", "dow": "Hari dalam minggu - turunan", "is_weekend": "Akhir pekan? - turunan", "cash_change": "Perubahan kas bertanda - turunan", "is_operational": "False hanya untuk modal awal - turunan", "outlier_amount": "Penanda outlier IQR x3 - turunan"},
}

def run(path=RAW):
    OUT_T.mkdir(parents=True, exist_ok=True); OUT_P.mkdir(parents=True, exist_ok=True)
    raw = load_raw(path); prof = profile(raw); cprof = column_profile(raw); val = validate(raw)
    clean_d, log = clean(raw)
    # rekonsiliasi angka akhir pada data bersih
    p, s, i, f = (clean_d[k] for k in SHEETS)
    recon = pd.DataFrame([
        dict(cek="Saldo kas akhir (laporan) vs hitung ulang", laporan=int(f.sort_values(["date", "transaction_id"]).cash_balance.iloc[-1]), hitung=int(f.cash_change.sum())),
        dict(cek="Stok akhir master vs pergerakan (SKU terlacak)", laporan=int(p[p.track_inventory].current_stock.sum()), hitung=int(p[p.track_inventory].opening_stock.sum() + i.quantity.sum())),
    ]); recon["selisih"] = recon.laporan - recon.hitung
    for k, d in clean_d.items(): d.to_csv(OUT_P / f"{k.lower()}_clean.csv", index=False)
    prof.to_csv(OUT_T / "01_profil_dataset.csv", index=False); cprof.to_csv(OUT_T / "02_profil_kolom.csv", index=False)
    val.to_csv(OUT_T / "03_hasil_validasi.csv", index=False); log.to_csv(OUT_T / "04_log_cleaning.csv", index=False); recon.to_csv(OUT_T / "05_rekonsiliasi.csv", index=False)
    rows = [dict(dataset=d, kolom=c, deskripsi=t) for d, m in DICT.items() for c, t in m.items()]
    pd.DataFrame(rows).to_csv(OUT_T / "06_kamus_data.csv", index=False)
    rep = dict(sumber=str(pathlib.Path(path).name), aturan_total=len(val), aturan_lulus=int((val.status == "LULUS").sum()),
               baris={k: len(v) for k, v in clean_d.items()}, rekonsiliasi=recon.to_dict("records"))
    (OUT_T / "laporan_kualitas_data.json").write_text(json.dumps(rep, indent=2, ensure_ascii=False))
    return clean_d, val, log, recon

if __name__ == "__main__":
    c, v, l, r = run(sys.argv[1] if len(sys.argv) > 1 else RAW)
    print(v[["kode", "status"]].status.value_counts().to_dict()); print(r.to_string())
