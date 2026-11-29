"""Membuat Roemah_Craft_Dataset_SIMULASI.xlsx (4 sheet, skema sama dengan dataset asli).

DATA INI SIMULASI. Dibuat reproducible (seed tetap) dan dikalibrasi agar agregatnya sama dengan
output notebook 01 dan 03 tim. Jangan disebut sebagai data transaksi asli Roemah Craft.
Pakai:  python generate_sim_data.py  [output.xlsx]
"""
import sys, numpy as np, pandas as pd
import gen_sales as gs, gen_inventory as gi, gen_finance as gf
from catalog import CATALOG, BAHAN

SEED_START = 2026

def build(seed_start=SEED_START):
    for seed in range(seed_start, seed_start + 200):
        try:
            rng = np.random.default_rng(seed)
            sales = gs.build_sales(rng); sales["transaction_id"] = [f"SLS-{i+1:05d}" for i in range(len(sales))]
            ev, _ = gi.build_inventory(sales, rng); po = gi.plan_purchases(ev, rng); inv, stock = gi.finalize(ev + po)
            fin = gf.build_finance(sales, inv, rng)
            return seed, sales, inv, stock, fin
        except AssertionError:
            continue
    raise RuntimeError("tidak ada seed yang memenuhi semua batasan")

def product_master(sales, stock):
    lp = gs._list_prices(); comp = sales[sales.status == "Completed"]; rows = []
    tr = {t["sku"]: t for t in gi.TRACKED}
    for pn, grp, unit, vs in CATALOG:
        for vn, sku, *_ in vs:
            buy, pos, onl = lp[sku]; c = comp[comp.sku == sku]
            if pn == "Buket Uang":
                nom = {"BKT-UNG-50": 50000, "BKT-UNG-100": 100000, "BKT-UNG-200": 200000, "BKT-UNG-300": 300000, "BKT-UNG-500": 500000, "BKT-UNG-1M": 1000000}[sku]
                buy, pos = gs.R500(nom * 1.0205), gs.R500(nom + 15000 + .0275 * nom); onl = pos + 10000
            t = tr.get(sku)
            rows.append(dict(product=pn, variant=vn, sku=sku, group=grp, **{"sales qty": int(c.qty.sum())}, **{"track inventory": "Yes" if t else "No"},
                **{"buy price": buy}, **{"subtotal buy price": buy * int(c.qty.sum())}, **{"sell price online": onl},
                **{"subtotal sell price online": onl * int(c[c.sales_channel == "Online"].qty.sum())}, **{"sell price pos": pos},
                **{"subtotal sell price pos": pos * int(c[c.sales_channel == "POS"].qty.sum())}, unit=unit,
                opening_stock=t["opening"] if t else 0, current_stock=stock[sku] if t else 0, minimum_stock=t["minimum"] if t else 0, product_status="Active"))
    for n, sku, unit, buy, *_ in BAHAN:
        t = tr[sku]
        rows.append(dict(product=n, variant=n, sku=sku, group="Bahan Pendukung", **{"sales qty": 0}, **{"track inventory": "Yes"}, **{"buy price": buy},
            **{"subtotal buy price": 0}, **{"sell price online": 0}, **{"subtotal sell price online": 0}, **{"sell price pos": 0}, **{"subtotal sell price pos": 0},
            unit=unit, opening_stock=t["opening"], current_stock=stock[sku], minimum_stock=t["minimum"], product_status="Active"))
    df = pd.DataFrame(rows); df.insert(0, "product_id", [f"PRD-{i+1:03d}" for i in range(len(df))]); return df

def sales_sheet(sales):
    s = sales.copy(); q = s.qty
    out = pd.DataFrame({"transaction_id": s.transaction_id, "date": s.date, "product": s["product"], "variant": s.variant, "sku": s.sku, "group": s.group,
        "sales qty": q, "track inventory": np.where(s.group == "Bunga Satuan", "Yes", "No"), "buy price": s.buy, "subtotal buy price": s.buy * q,
        "sell price online": s.onl, "subtotal sell price online": np.where(s.sales_channel == "Online", s.onl * q, 0),
        "sell price pos": s.pos, "subtotal sell price pos": np.where(s.sales_channel == "POS", s.pos * q, 0),
        "sales_channel": s.sales_channel, "unit_price_applied": s.unit_price, "discount": s.discount, "promotion_flag": s.promotion_flag,
        "transaction_status": s.status})
    return out

NOTE = ("DATA SIMULASI - bukan data transaksi asli Roemah Craft. Dibuat oleh data-science/src/sim/generate_sim_data.py "
        "(seed tetap) dan dikalibrasi agar agregatnya sama dengan output notebook 01 dan 03 tim A26-CS157. "
        "Dipakai untuk pengembangan, pengujian, dan demonstrasi. Hasil analisis dari data ini tidak boleh dianggap "
        "bukti performa pada transaksi nyata. Ganti dengan Roemah_Craft_Dataset.xlsx asli (skema sama) untuk analisis sebenarnya.")

def main(out="Roemah_Craft_Dataset_SIMULASI.xlsx"):
    seed, sales, inv, stock, fin = build()
    pm = product_master(sales, stock); ss = sales_sheet(sales)
    with pd.ExcelWriter(out, engine="openpyxl", datetime_format="YYYY-MM-DD") as w:
        pm.to_excel(w, "Product_Master", index=False); ss.to_excel(w, "Sales_Transaction", index=False)
        inv.to_excel(w, "Inventory_Movement", index=False); fin.to_excel(w, "Financial_Transaction", index=False)
        pd.DataFrame({"keterangan": [NOTE, f"seed terpilih: {seed}"]}).to_excel(w, "README_SIMULASI", index=False)
    print("OK", out, "seed", seed, [len(x) for x in (pm, ss, inv, fin)])

if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "Roemah_Craft_Dataset_SIMULASI.xlsx")
