"""Bandingkan hitungan MANUAL (pandas dari xlsx mentah) dengan hasil SISTEM (API) pada beberapa skenario periode.
Memenuhi indikator plan: 'Hasil sistem sama dengan perhitungan manual pada seluruh skenario pengujian'.
Prasyarat: API di :4000 dengan seed bersih.  Jalankan: python e2e/manual_check.py"""
import json, pathlib, urllib.request, http.cookiejar
import pandas as pd
ROOT = pathlib.Path(__file__).resolve().parents[1]
X = ROOT / "data-science/data/raw/Roemah_Craft_Dataset_SIMULASI.xlsx"
fin = pd.read_excel(X, "Financial_Transaction"); inv = pd.read_excel(X, "Inventory_Movement"); pm = pd.read_excel(X, "Product_Master"); fin["date"] = pd.to_datetime(fin["date"])

cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj)); H = {"Content-Type": "application/json", "X-Requested-With": "rcms"}
def call(path, body=None):
    r = urllib.request.Request("http://127.0.0.1:4000/api/v1" + path, data=json.dumps(body).encode() if body else None, headers=H, method="POST" if body else "GET"); return json.load(op.open(r))
call("/auth/login", {"email": "owner@roemahcraft.id", "password": "Owner#2026"})

SC = [("Seluruh periode", "2025-09-01", "2026-08-31"), ("September 2025", "2025-09-01", "2025-09-30"), ("Maret 2026 (puncak)", "2026-03-01", "2026-03-31"), ("Tiga bulan pertama (Sep-Nov 2025)", "2025-09-01", "2025-11-30"), ("Satu hari: 2025-12-24", "2025-12-24", "2025-12-24"), ("Semester 2 (Mar-Agu 2026)", "2026-03-01", "2026-08-31")]
rows = []
for name, a, b in SC:
    d = fin[(fin.date >= a) & (fin.date <= b)]
    inc = int(d[d.transaction_type == "Income"].amount.sum()); exp = int(d[d.transaction_type == "Expense"].amount.sum())
    cap = int(fin[fin.transaction_type == "Initial Capital"].amount.sum()) if a <= str(fin[fin.transaction_type == "Initial Capital"].date.iloc[0].date()) <= b else 0
    bal_manual = int(fin[(fin.date <= b)].apply(lambda r: -r.amount if r.transaction_type == "Expense" else r.amount, axis=1).sum())
    s = call(f"/finance/summary?from={a}&to={b}")["data"]
    for k, m, v in [("pemasukan", inc, s["income"]), ("pengeluaran", exp, s["expense"]), ("laba/rugi", inc - exp, s["profit"]), ("saldo kas s.d. akhir periode", bal_manual, s["balance"])]:
        rows.append(dict(skenario=name, ukuran=k, manual=m, sistem=v, selisih=v - m, hasil="SAMA" if v == m else "BEDA"))
# stok: stok akhir sistem = stok awal + total pergerakan, per item
items = {i["sku"]: i for i in call("/items?tracked=true")["data"]}
bad = 0
for _, p in pm[pm["track inventory"].astype(str).str.lower() == "yes"].iterrows():
    man = int(p.opening_stock + inv[inv.sku == p.sku].quantity.sum()); sis = items[p.sku]["stock"]; bad += man != sis
rows.append(dict(skenario="Stok 16 item terlacak", ukuran="stok akhir = stok awal + total pergerakan", manual=16, sistem=16 - bad, selisih=-bad, hasil="SAMA" if bad == 0 else "BEDA"))
out = pd.DataFrame(rows); out.to_csv(ROOT / "docs/hasil_manual_vs_sistem.csv", index=False); print(out.to_string()); print(f"\n{(out.hasil == 'SAMA').sum()}/{len(out)} sama")
