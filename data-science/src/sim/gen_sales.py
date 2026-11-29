"""Generator transaksi penjualan simulasi (1.303 baris) yang cocok dengan agregat notebook."""
import numpy as np, pandas as pd
from fit import fit_matrix
from targets import *
from catalog import CATALOG

CLOSED = pd.to_datetime(["2025-09-14","2025-10-12","2025-11-09","2025-12-25","2026-01-01","2026-01-18","2026-02-17",
    "2026-03-20","2026-03-21","2026-04-05","2026-05-14","2026-06-07","2026-07-05","2026-08-17"])
SERVICE_PRICE = {"DEK-SRH-STD":(150000,160000),"DEK-SRH-PRM":(275000,290000),"DEK-MBL-SDH":(700000,720000),
  "DEK-MBL-LKP":(1100000,1140000),"DEK-AKR-CST":(450000,470000),"SWA-STF-BS":(100000,105000),"SWA-STF-KC":(70000,75000),"SWA-KSR-HS":(85000,90000)}
# bobot musiman relatif per produk (index 0 = Sep 2025)
SEASON = {
 "Buket Wisuda Boneka":[1,.8,.8,.6,.7,.8,2.2,2.4,1.6,1.8,2.2,1.2],
 "Buket Mawar":[.8,.8,1,2,.9,2.6,1.4,.8,.8,.8,.8,.7],
 "Sewa Standing Flower":[1,1,1.2,2,1,1.2,2.4,1,1,1,1.2,.8],
 "Buket Uang":[1,1.1,1.3,.5,.8,2.2,3,.5,.8,.9,1.2,.9],
}
PRODUCTS = [(p, g, u, v) for p, g, u, v in CATALOG]
PCOMP = {**PRODUCT_COMPLETED, **{k: (v, v) for k, v in OTHER_PRODUCTS.items()}}

def _weights(name):
    w = np.array(SEASON.get(name, [1] * 12), float)
    return w / w.mean()

def txn_matrices(rng):
    names = [p[0] for p in PRODUCTS]
    ptx = [PCOMP[n][1] for n in names]; pq = [PCOMP[n][0] for n in names]
    seed = np.array([[ptx[i] / 12 * _weights(n)[m] * SALES_TXN[m] / (sum(SALES_TXN) / 12) for m in range(12)]
                     for i, n in enumerate(names)])
    lb = np.zeros((len(names), 12))
    for n in ("Buket Uang", "Dekorasi Mobil Pengantin", "Sewa Standing Flower"):
        lb[names.index(n)] = 1
    ub = np.full((len(names), 12), 1e9)
    ub[names.index("Buket Uang")] = [EXPENSE["Dana Isi Buket Uang"][1][m] // 25000 // 2 for m in range(12)]
    sw = names.index("Sewa Standing Flower")
    ub[sw] = [max(1, EXPENSE["Biaya Operasional Sewa"][1][m] // 15000 - (1 if m in (3, 9) else 0)) for m in range(12)]
    ub[names.index("Sewa Kotak Seserahan")] = [1 if m in (3, 9) else 0 for m in range(12)]
    lb[names.index("Sewa Kotak Seserahan")] = [1 if m in (3, 9) else 0 for m in range(12)]
    T = fit_matrix(ptx, SALES_TXN, seed, lb=lb, ub=ub)
    ex_p = [q - t for q, t in zip(pq, ptx)]; ex_m = [q - t for q, t in zip(SALES_QTY, SALES_TXN)]
    E = fit_matrix(ex_p, ex_m, np.maximum(T * np.array(ex_p)[:, None] / np.maximum(np.array(ptx)[:, None], 1), .01),
                   lb=np.zeros_like(T), ub=9 * T)
    return names, T, E

def qty_split(n, extra, rng):
    q = np.ones(n, int)
    while extra > 0:
        i = rng.integers(n)
        if q[i] < 10: q[i] += 1; extra -= 1
    return q

R500 = lambda x: int(round(x / 500.0)) * 500
INCOME_OF = {"Buket": "Penjualan Buket", "Bloombox": "Penjualan Bloombox", "Bunga Satuan": "Penjualan Bunga Satuan",
             "Jasa Dekorasi": "Jasa Dekorasi", "Sewa": "Sewa Perlengkapan Acara"}
REFUND_SLOTS = [2, 0, 3, 2, 2, 3, 5, 0, 2, 0, 1, 4]

def _rows_skeleton(rng):
    names, T, E = txn_matrices(rng)
    rows = []
    for pi, (pname, grp, unit, vs) in enumerate(PRODUCTS):
        for m in range(12):
            n = int(T[pi, m])
            if n:
                q = qty_split(n, int(E[pi, m]), rng)
                rows += [dict(product=pname, group=grp, m=m, qty=int(x), status="Completed") for x in q]
    pool = {"Buket": [p for p in PRODUCTS if p[1] == "Buket" and p[0] != "Buket Uang"],
            "Bloombox": [p for p in PRODUCTS if p[1] == "Bloombox"], "Bunga Satuan": [p for p in PRODUCTS if p[1] == "Bunga Satuan"],
            "Jasa Dekorasi": [p for p in PRODUCTS if p[1] == "Jasa Dekorasi"]}
    slots = [m for m, c in enumerate(REFUND_SLOTS) for _ in range(c)]; rng.shuffle(slots)
    multi = [m for m, c in enumerate(REFUND_SLOTS) if c >= 2]
    bg_m = [int(x) for x in rng.choice(multi, 4, replace=False)]                 # tiap bunga satuan di bulan berbeda
    rest = list(slots)
    for m in bg_m: rest.remove(m)
    kinds = ["Buket"] * 15 + ["Bloombox"] * 2 + ["Jasa Dekorasi"] * 3; rng.shuffle(kinds)
    assign = [(m, "Bunga Satuan") for m in bg_m] + list(zip(rest, kinds))
    for m, k in assign:
        p = pool[k][rng.integers(len(pool[k]))]
        rows.append(dict(product=p[0], group=p[1], m=m, qty=int(rng.integers(1, 3)) if k == "Bunga Satuan" else 1, status="Refunded"))
    allp = [p for p in PRODUCTS if p[0] != "Buket Uang"]
    for _ in range(STATUS["Cancelled"]):
        p = allp[rng.integers(len(allp))]
        rows.append(dict(product=p[0], group=p[1], m=int(rng.choice(12, p=np.array(SALES_TXN) / sum(SALES_TXN))),
                         qty=int(rng.integers(1, 3)) if p[1] != "Jasa Dekorasi" else 1, status="Cancelled"))
    return pd.DataFrame(rows)

def _assign_channel(df, rng):
    comp = df.index[df.status == "Completed"].to_numpy()
    pos = set(rng.choice(comp, CHANNEL_COMPLETED["POS"][0], replace=False).tolist())
    q = df.qty.to_dict(); tgt = CHANNEL_COMPLETED["POS"][1]
    for _ in range(200000):
        diff = tgt - sum(q[i] for i in pos)
        if diff == 0: break
        i = int(rng.choice(list(pos))); j = int(rng.choice([c for c in comp if c not in pos]))
        if abs(diff - (q[j] - q[i])) < abs(diff): pos.remove(i); pos.add(j)
    assert sum(q[i] for i in pos) == tgt, "channel qty tidak cocok"
    other = df.index[df.status != "Completed"].to_numpy()
    pos |= set(rng.choice(other, CHANNEL_ALL["POS"] - CHANNEL_COMPLETED["POS"][0], replace=False).tolist())
    df["sales_channel"] = ["POS" if i in pos else "Online" for i in df.index]

def _assign_variants(df, rng):
    vmap = {p[0]: p[3] for p in PRODUCTS}; df["variant"] = ""; df["sku"] = ""
    for pname, g in df.groupby("product"):
        vs = vmap[pname]; w = rng.permutation(np.arange(len(vs), 0, -1) ** 1.3).astype(float); w /= w.sum()
        ch = rng.choice(len(vs), len(g), p=w)
        comp_idx = [k for k, i in enumerate(g.index) if g.status[i] == "Completed"]
        for vi in range(len(vs)):
            if vi not in ch[comp_idx]:
                dup = [k for k in comp_idx if (ch[comp_idx] == ch[k]).sum() > 1]
                ch[dup[0]] = vi
        for k, i in enumerate(g.index): df.at[i, "variant"] = vs[ch[k]][0]; df.at[i, "sku"] = vs[ch[k]][1]

def _assign_dates(df, rng):
    closed = set(CLOSED); df["date"] = pd.NaT
    for m in range(12):
        mi = df.index[df.m == m].to_numpy(); mo = pd.Period(MONTHS[m]).start_time
        days = [d for d in pd.date_range(mo, mo + pd.offsets.MonthEnd(0)) if d not in closed]
        w = np.array([1.5 if d.dayofweek >= 5 else 1.0 for d in days]); w /= w.sum()
        inc_i = [i for i in mi if df.at[i, "status"] != "Cancelled"]
        first = rng.permutation(inc_i)[:len(days)]
        for k, i in enumerate(first): df.at[i, "date"] = days[k]
        for i in mi[~np.isin(mi, first)]: df.at[i, "date"] = days[rng.choice(len(days), p=w)]
    df["date"] = pd.to_datetime(df["date"])

def _list_prices():
    lp = {}
    for pname, grp, unit, vs in PRODUCTS:
        for vn, sku, buy, pos, onl in vs:
            if sku in SERVICE_PRICE:
                pos, onl = SERVICE_PRICE[sku]; buy = R500(pos * (0.45 if grp == "Jasa Dekorasi" else 0.15))
            lp[sku] = (buy, pos, onl)
    return lp

def _tier(isi):
    for lim, sku in [(75000, "BKT-UNG-50"), (150000, "BKT-UNG-100"), (250000, "BKT-UNG-200"), (400000, "BKT-UNG-300"), (750000, "BKT-UNG-500")]:
        if isi <= lim: return sku
    return "BKT-UNG-1M"

def _money_rows(df, rng):
    """Buket Uang: nominal isi dialokasikan per bulan = total 'Dana Isi Buket Uang' di target (kelipatan 25.000)."""
    df["isi_total"] = 0
    for m in range(12):
        idx = df.index[(df.m == m) & (df["product"] == "Buket Uang")].to_numpy()
        U = EXPENSE["Dana Isi Buket Uang"][1][m] // 25000
        base = df.loc[idx, "qty"].to_numpy().astype(int); assert base.sum() <= U, (m, base.sum(), U)
        u = base.copy(); rest = U - u.sum()
        w = rng.dirichlet(np.ones(len(idx)) * 0.6); add = rng.multinomial(rest, w)
        u = u + add
        df.loc[idx, "isi_total"] = u * 25000
        for i, ut in zip(idx, u):
            unit = df.at[i, "isi_total"] / df.at[i, "qty"]; sk = _tier(unit)
            df.at[i, "sku"] = sk; df.at[i, "variant"] = next(v[0] for p in PRODUCTS if p[0] == "Buket Uang" for v in p[3] if v[1] == sk)

def build_sales(rng):
    df = _rows_skeleton(rng); _assign_channel(df, rng); _assign_variants(df, rng); _assign_dates(df, rng); _money_rows(df, rng)
    lp = _list_prices()
    df["buy"] = df.sku.map(lambda s: lp[s][0]); df["pos"] = df.sku.map(lambda s: lp[s][1]); df["onl"] = df.sku.map(lambda s: lp[s][2])
    uang = df["product"] == "Buket Uang"
    fee = lambda isi, ch: R500(15000 + 0.0275 * isi + (10000 if ch == "Online" else 0))
    df["unit_price"] = np.where(df.sales_channel == "POS", df.pos, df.onl).astype(int); df["discount"] = 0
    for i in df.index[uang]:
        unit = df.at[i, "isi_total"] / df.at[i, "qty"]; amt = df.at[i, "isi_total"] + df.at[i, "qty"] * fee(unit, df.at[i, "sales_channel"])
        up = -(-amt // df.at[i, "qty"] // 500) * 500; df.at[i, "unit_price"] = int(up); df.at[i, "discount"] = int(up * df.at[i, "qty"] - amt)
        df.at[i, "buy"] = int(R500(unit * 1.0205)); df.at[i, "pos"] = int(R500(unit + 15000 + .0275 * unit)); df.at[i, "onl"] = df.at[i, "pos"] + 10000
    promo = (~uang) & (rng.random(len(df)) < 0.12)
    df.loc[promo, "discount"] = [R500(rng.uniform(.05, .10) * df.at[i, "unit_price"] * df.at[i, "qty"]) for i in df.index[promo]]
    df["promotion_flag"] = ((df.discount > 0) & ~uang | promo).astype(int)
    df["inc_cat"] = df.group.map(INCOME_OF); inc = df.status.isin(["Completed", "Refunded"])
    df["amount"] = df.unit_price * df.qty - df.discount
    # --- cocokkan total pemasukan per kategori x bulan ---
    MINU = {"Buket": 40000, "Bloombox": 75000, "Bunga Satuan": 12000, "Jasa Dekorasi": 150000, "Sewa": 70000}
    df["minrow"] = df.group.map(MINU) * df.qty
    for m in range(12):                                   # nilai nota yang di-refund harus >= nilai refund bulan itu
        rf = df[(df.status == "Refunded") & (df.m == m) & (df.group != "Bunga Satuan")]
        if len(rf): df.loc[rf.index, "minrow"] = np.maximum(df.loc[rf.index, "minrow"], -(-int(1.25 * EXPENSE["Refund Pelanggan"][1][m] / len(rf)) // 500) * 500)
    cats = list(INCOME_CAT); rowT = [INCOME_CAT[c][1] for c in cats]
    seed = np.zeros((5, 12)); lb = np.zeros((5, 12)); ub = np.zeros((5, 12))
    for ci, c in enumerate(cats):
        for m in range(12):
            s = df[inc & (df.inc_cat == c) & (df.m == m)]
            seed[ci, m] = s.amount.sum()
            if len(s):
                lb[ci, m] = s[s["product"] == "Buket Uang"].amount.sum() + s[s["product"] != "Buket Uang"].minrow.sum(); ub[ci, m] = 1e9
    cellT = fit_matrix(rowT, CASH_IN, seed, lb=lb, ub=ub, step=500)
    for ci, c in enumerate(cats):
        for m in range(12):
            s = df[inc & (df.inc_cat == c) & (df.m == m)]
            if not len(s): continue
            var = s[s["product"] != "Buket Uang"]; target = int(cellT[ci, m] - s[s["product"] == "Buket Uang"].amount.sum())
            if not len(var): assert target == 0, (c, m, target); continue
            slack = target - var.minrow.sum(); assert slack >= 0, (c, m, slack)
            ex = np.maximum(var.amount.to_numpy() - var.minrow.to_numpy(), 1).astype(float) * np.where(var.status.to_numpy() == 'Refunded', 8, 1); w = ex / ex.sum()
            q = var.qty.to_numpy(); mu = var.minrow.to_numpy()
            newa = mu + (np.floor(slack * w / (500 * q)) * 500 * q).astype(int)
            ab = int(np.argmin(q * 1e6 + np.arange(len(q)))); newa[ab] = 0; newa[ab] = target - newa.sum()
            assert newa[ab] >= mu[ab], (c, m, newa[ab], mu[ab])
            for k, i in enumerate(var.index):
                dsc = int(df.at[i, "discount"]) if df.at[i, "promotion_flag"] and k != ab else 0
                up = -(-(newa[k] + dsc) // q[k] // 500) * 500
                df.at[i, "unit_price"] = int(up); df.at[i, "discount"] = int(up * q[k] - newa[k])
    df["amount"] = df.unit_price * df.qty - df.discount
    df["buy"] = df.buy.astype(int)
    return df.sort_values(["date", "product"]).reset_index(drop=True)
