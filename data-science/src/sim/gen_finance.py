"""Generator transaksi keuangan simulasi (1.997 baris) yang cocok dengan agregat notebook."""
import numpy as np, pandas as pd
from targets import *
from gen_sales import CLOSED

def _split(total, n, w, rng, base=15000, step=500):
    """Bagi `total` ke n baris (tiap baris >= base, kelipatan step), proporsional bobot w."""
    slack = total - base * n; assert slack >= 0, (total, n)
    w = np.asarray(w, float); w = w / w.sum()
    a = base + (np.floor(slack * w / step) * step).astype(int)
    a[int(np.argmax(w))] += total - a.sum(); return a

def _mi(d): return (d.year - 2025) * 12 + d.month - 9

def build_finance(sales, inv, rng):
    R = []
    add = lambda d, t, c, a, desc, ref, pay: R.append(dict(date=d, transaction_type=t, category=c, amount=int(a), description=desc, ref=ref, pay=pay))
    add(pd.Timestamp("2025-09-01"), "Initial Capital", "Modal Awal", CAPITAL, "Modal awal usaha", None, ["Transfer Bank"])
    inc = sales[sales.status.isin(["Completed", "Refunded"])]
    for _, r in inc.iterrows():
        add(r["date"], "Income", r["inc_cat"], r["amount"], f'Penjualan {r["product"]} - {r["variant"]} ({r["sales_channel"]})', r["transaction_id"],
            ["Tunai", "QRIS", "QRIS"] if r["sales_channel"] == "POS" else ["Transfer Bank", "E-Wallet", "QRIS"])
    for _, r in inc[inc["product"] == "Buket Uang"].iterrows():
        add(r["date"], "Expense", "Dana Isi Buket Uang", r["isi_total"], f'Dana isi {r["variant"]}', r["transaction_id"], ["Tunai", "Transfer Bank"])
    for cat, grp, desc, pay in [("Biaya Langsung Jasa Dekorasi", "Jasa Dekorasi", "Biaya langsung dekorasi", ["Tunai", "Transfer Bank"]),
                                ("Biaya Operasional Sewa", "Sewa", "Biaya operasional sewa", ["Tunai"])]:
        for m in range(12):
            g = inc[(inc.group == grp) & (inc.m == m)]
            a = _split(EXPENSE[cat][1][m], len(g), rng.random(len(g)) + .3, rng, step=500)
            for (_, r), x in zip(g.iterrows(), a): add(r["date"], "Expense", cat, x, f'{desc} {r["variant"]}', r["transaction_id"], pay)
    ref = sales[sales.status == "Refunded"]
    for m in range(12):
        g = ref[ref.m == m]; T = EXPENSE["Refund Pelanggan"][1][m]
        if not len(g): assert T == 0; continue
        amt = g.amount.to_numpy().astype(float); a = (np.floor(T * amt / amt.sum() / 500) * 500).astype(int); a[int(np.argmax(amt))] += T - a.sum()
        assert (a >= 15000).all() and (a <= amt).all(), ("refund infeasible", m)
        for (_, r), x in zip(g.iterrows(), a): add(r["date"], "Expense", "Refund Pelanggan", x, f'Pengembalian dana {r["product"]}', r["transaction_id"], ["Transfer Bank", "E-Wallet", "Tunai"])
    sin = inv[inv.movement_type == "Stock In"].copy(); sin["m"] = sin.date.map(_mi)
    price = {"BHN-KRT":1800,"BHN-PTA":800,"BHN-CLP":2200,"BHN-KWT":9500,"BHN-KTU":1500,"BHN-ISL":6500,"BHN-LEM":21000,"BHN-FMF":8500,"BHN-BNK":32000,"BHN-SNK":45000,"BHN-ART":14000,"BHN-BOX":13500,
             "BGS-MWR":5500,"BGS-LLY":9000,"BGS-TLP":11000,"BGS-BBR":6500}
    for cat, pref, desc in [("Pembelian Bahan Baku", "BHN", "Pembelian"), ("Pembelian Barang Dagang", "BGS", "Pembelian bunga satuan")]:
        for m in range(12):
            g = sin[(sin.sku.str.startswith(pref)) & (sin.m == m)]
            a = _split(EXPENSE[cat][1][m], len(g), g.quantity.to_numpy() * g.sku.map(price).to_numpy(), rng)
            for (_, r), x in zip(g.iterrows(), a): add(r["date"], "Expense", cat, x, f'{desc} {r["product"]} x{r["quantity"]} {r["unit"]}', r["reference_id"], ["Transfer Bank", "Tunai"])
    cap = [t // 15000 for t in EXPENSE["Ongkos Kirim Pembelian"][1]]; cnt = np.array([min(c, 1 + len(sin[sin.m == m]) // 4) for m, c in enumerate(cap)])
    while cnt.sum() != 58:
        i = int(rng.integers(12)); s = 1 if cnt.sum() < 58 else -1
        if 1 <= cnt[i] + s <= min(cap[i], len(sin[sin.m == i])): cnt[i] += s
    for m in range(12):
        g = sin[sin.m == m].drop_duplicates("reference_id"); g = g.iloc[rng.permutation(len(g))[:cnt[m]]]
        a = _split(EXPENSE["Ongkos Kirim Pembelian"][1][m], len(g), rng.random(len(g)) + .3, rng)
        for (_, r), x in zip(g.iterrows(), a): add(r["date"], "Expense", "Ongkos Kirim Pembelian", x, "Ongkos kirim pembelian " + r["reference_id"], r["reference_id"], ["Transfer Bank", "Tunai"])
    fixed = [("Gaji Karyawan", 28, "Gaji karyawan", ["Transfer Bank"]), ("Sewa Tempat", 3, "Sewa tempat usaha", ["Transfer Bank"]),
             ("Internet & Telepon", 5, "Internet dan telepon", ["Transfer Bank", "E-Wallet"]), ("Listrik & Air", 10, "Listrik dan air", ["Transfer Bank", "E-Wallet", "QRIS"]),
             ("Iklan & Promosi", 12, "Iklan dan promosi", ["Transfer Bank", "E-Wallet"]), ("Transportasi Operasional", 20, "Transportasi operasional", ["Tunai", "E-Wallet"]),
             ("Biaya Lain-lain", 22, "Biaya lain-lain", ["Tunai"])]
    for cat, day, desc, pay in fixed:
        for m in range(12):
            T = EXPENSE[cat][1][m]
            if not T: continue
            d = pd.Period(MONTHS[m]).start_time + pd.Timedelta(days=day - 1)
            while d in set(CLOSED): d += pd.Timedelta(days=1)
            parts = [3000000, 2000000] if cat == "Gaji Karyawan" else [T]
            for k, x in enumerate(parts): add(d, "Expense", cat, x, f'{desc} {MONTHS[m]}' + (f" ({k+1})" if len(parts) > 1 else ""), None, pay)
    df = pd.DataFrame(R); df["o"] = df.transaction_type.map({"Initial Capital": 0, "Income": 1, "Expense": 2})
    df = df.sort_values(["date", "o"], kind="stable").reset_index(drop=True)
    # metode pembayaran: acak dalam himpunan yang diizinkan, lalu perbaiki agar kuota tepat
    df["payment_method"] = [p[int(rng.integers(len(p)))] for p in df.pay]
    for _ in range(100000):
        cnt = df.payment_method.value_counts().to_dict(); over = [k for k, v in PAYMENT.items() if cnt.get(k, 0) > v]
        if not over: break
        k = over[0]; under = [u for u, v in PAYMENT.items() if cnt.get(u, 0) < v]
        cand = [i for i in df.index[df.payment_method == k] if any(u in df.at[i, "pay"] for u in under)]
        if not cand: raise AssertionError("kuota metode pembayaran tidak terpenuhi")
        i = cand[int(rng.integers(len(cand)))]; df.at[i, "payment_method"] = [u for u in under if u in df.at[i, "pay"]][0]
    sign = df.transaction_type.map({"Initial Capital": 1, "Income": 1, "Expense": -1})
    df["cash_balance"] = (sign * df.amount).cumsum()
    df.insert(0, "transaction_id", [f"FIN-{i+1:04d}" for i in range(len(df))])
    df = df.rename(columns={"ref": "reference_id"})
    return df[["transaction_id", "date", "transaction_type", "category", "amount", "description", "payment_method", "reference_id", "cash_balance"]]
