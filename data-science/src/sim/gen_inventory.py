"""Generator pergerakan stok simulasi (1.021 baris) untuk 16 SKU terlacak, cocok dengan agregat notebook."""
import numpy as np, pandas as pd
from targets import *
from catalog import BAHAN, CATALOG
CLOSED_DATES = ["2025-09-14","2025-10-12","2025-11-09","2025-12-25","2026-01-01","2026-01-18","2026-02-17","2026-03-20","2026-03-21","2026-04-05","2026-05-14","2026-06-07","2026-07-05","2026-08-17"]

BUNGA = [("BGS-MWR", 240, 40), ("BGS-LLY", 150, 25), ("BGS-TLP", 120, 25), ("BGS-BBR", 159, 20)]  # sku, opening, min
BAHAN_FIX = {"BHN-SNK": (20, 10, 6), "BHN-ART": (10, 5, 4), "BHN-BOX": (30, 15, 5)}  # opening, min, usage/minggu
UNIT = {b[1]: b[2] for b in BAHAN}; UNIT.update({s: "tangkai" for s, _, _ in BUNGA})
NAME = {b[1]: b[0] for b in BAHAN}
for pn, g, u, vs in CATALOG:
    if pn == "Bunga Satuan":
        for vn, sku, *_ in vs: NAME[sku] = pn
TRACKED = []
for n, sku, unit, buy, op, mn, use in BAHAN:
    if sku in BAHAN_FIX: op, mn, use = BAHAN_FIX[sku]
    TRACKED.append(dict(sku=sku, opening=op, minimum=mn, use=use, kind="bahan", buy=buy))
for sku, op, mn in BUNGA:
    TRACKED.append(dict(sku=sku, opening=op, minimum=mn, use=0, kind="bunga", buy=0))
assert sum(t["opening"] for t in TRACKED) == OPENING_SUM

def weeks():
    mons = pd.date_range("2025-09-01", "2026-08-24", freq="7D")
    return [(m, f"USE-{m.isocalendar().year}-W{m.isocalendar().week:02d}") for m in mons]

def _scale_to(vals, total, lo=1, rng=None):
    v = np.maximum(lo, np.rint(np.asarray(vals, float) * total / np.sum(vals))).astype(int)
    d = total - v.sum()
    while d != 0:
        i = rng.integers(len(v)); s = 1 if d > 0 else -1
        if v[i] + s >= lo: v[i] += s; d -= s
    return v

def build_inventory(sales, rng):
    bahan = [t for t in TRACKED if t["kind"] == "bahan"]
    bsales = sales[(sales.group == "Bunga Satuan") & sales.status.isin(["Completed", "Refunded"])]
    S_out = int(bsales.qty.sum()); U_total = -INV_TOTALS["out"] - S_out
    wk = weeks(); pairs = [(w, t["sku"]) for w in range(len(wk)) for t in bahan]
    pick = [pairs[i] for i in rng.choice(len(pairs), INV["Pemakaian Produksi"][0], replace=False)]
    mon_w = np.array(SALES_QTY) / np.mean(SALES_QTY); use = {t["sku"]: t["use"] for t in bahan}
    raw = [use[s] * mon_w[min(11, max(0, (wk[w][0].year - 2025) * 12 + wk[w][0].month - 9))] * rng.lognormal(0, .35) for w, s in pick]
    q = _scale_to(raw, U_total, 1, rng)
    top = int(np.argmax(q)); delta = int(q[top] - 350); q[top] = 350
    others = [i for i in range(len(q)) if i != top and q[i] > 1]
    for k in range(abs(delta)): q[others[k % len(others)]] += 1 if delta > 0 else -1
    ev = [dict(date=wk[w][0] + pd.Timedelta(days=4), sku=s, type="Stock Out", qty=-int(x), source="Pemakaian Produksi",
               notes="Pemakaian bahan produksi mingguan", ref=wk[w][1]) for (w, s), x in zip(pick, q)]
    for _, r in bsales.iterrows():
        ev.append(dict(date=r["date"], sku=r["sku"], type="Stock Out", qty=-int(r["qty"]), source="Penjualan",
                       notes="Penjualan " + r["variant"], ref=r["transaction_id"]))
    # susut/rusak dan stok opname
    skus = [t["sku"] for t in TRACKED]; w = np.array([1 if t["kind"] == "bahan" else 3 for t in TRACKED], float); w /= w.sum()
    susut_sku = rng.choice(skus, INV["Susut/Rusak"][0], p=w)
    sq = np.minimum(9, 1 + rng.geometric(.45, len(susut_sku)) - 1)
    d = -286 + int(sq.sum())
    sq = sq.copy(); sq[0] = 9
    while sq.sum() != 286:
        i = rng.integers(len(sq)); s = 1 if sq.sum() < 286 else -1
        if 1 <= sq[i] + s <= 9 and i != 0: sq[i] += s
    day = lambda: pd.Timestamp("2025-09-01") + pd.Timedelta(days=int(rng.integers(0, 365)))
    for s, x in zip(susut_sku, sq):
        ev.append(dict(date=day(), sku=s, type="Adjustment", qty=-int(x), source="Susut/Rusak",
                       notes=("Bunga layu" if s.startswith("BGS") else "Bahan rusak/terpakai sisa"), ref=""))
    for s, x in zip(rng.choice(skus, 6, replace=False), [2, 1, -1, -2, 1, -1]):
        ev.append(dict(date=day(), sku=s, type="Adjustment", qty=x, source="Stok Opname", notes="Penyesuaian hasil hitung fisik", ref=""))
    return ev, S_out

def _open(d, closed):
    while d in closed: d += pd.Timedelta(days=1)
    return d

ORDER = {"Stock In": 0, "Stock Out": 1, "Adjustment": 2}
BGS_ASSIGN = {}
_cap = [t // 15000 for t in EXPENSE["Pembelian Barang Dagang"][1]]
_cnt = [min(c, x) for c, x in zip(_scale_to([c ** .5 for c in _cap], 64, 1, np.random.default_rng(5)), _cap)]
assert sum(_cnt) == 64, _cnt
_off = [(pd.Period(m).start_time - pd.Timestamp("2025-09-01")).days for m in MONTHS]
BGS_DAYS = sorted(_off[m] + 2 + 4 * j for m in range(12) for j in range(_cnt[m]))

def _end_stock():
    e = {t["sku"]: int(round(t["opening"] * CURRENT_SUM / OPENING_SUM)) for t in TRACKED}
    e["BHN-KRT"] = 388
    d = CURRENT_SUM - sum(e.values()); ks = [k for k in e if k != "BHN-KRT"]; i = 0
    while d != 0:
        s = 1 if d > 0 else -1; e[ks[i % len(ks)]] += s; d -= s; i += 1
    return e

def plan_purchases(ev, rng, tries=0):
    by = {t["sku"]: [] for t in TRACKED}
    for x in ev: by[x["sku"]].append(x)
    end = _end_stock(); op = {t["sku"]: t["opening"] for t in TRACKED}; mn = {t["sku"]: t["minimum"] for t in TRACKED}
    T = {s: -sum(x["qty"] for x in by[s]) + end[s] - op[s] for s in by}
    bahan = [s for s in by if s.startswith("BHN")]
    nb = _scale_to([T[s] ** .6 for s in bahan], INV["Stock In"][0] - 64, 4, rng)
    n = dict(zip(bahan, nb)); bg = [s for s in by if s.startswith("BGS")]
    n.update(dict(zip(bg, _scale_to([T[s] for s in bg], 64, 6, rng))))
    lab = [s for s in bg for _ in range(n[s])]; rng.shuffle(lab); BGS_ASSIGN.clear()
    for s in bg: BGS_ASSIGN[s] = []
    for s, d in zip(lab, BGS_DAYS): BGS_ASSIGN[s].append(d)
    for _ in range(50):                                   # pastikan tiap baris <= 505
        big = [s for s in by if T[s] / n[s] > 400 and n[s] < 60]
        if not big: break
        for s in big: n[s] += 1
        extra = sum(n.values()) - INV["Stock In"][0]
        for s in sorted(bahan, key=lambda z: T[z] / n[z])[:extra]: n[s] -= 1
    assert sum(n.values()) == INV["Stock In"][0], sum(n.values())
    start = pd.Timestamp("2025-09-01"); lines = []
    for s in by:
        k = n[s]; span = 364 / k
        ds = sorted(min(364, max(0, int(round((i + .5) * span + rng.uniform(-span / 3, span / 3))))) for i in range(k))
        if s.startswith("BGS"): ds = sorted(BGS_ASSIGN[s])
        lines += [dict(sku=s, day=d) for d in ds]
    # 11 pasang pembelian berbeda SKU berbagi nomor PO
    cand = sorted([i for i, l in enumerate(lines) if l["sku"].startswith("BHN")], key=lambda i: lines[i]["day"])
    used, pairs = set(), []
    for a, b in zip(cand, cand[1:]):
        if len(pairs) < 11 and a not in used and b not in used and lines[a]["sku"] != lines[b]["sku"] and 0 <= lines[b]["day"] - lines[a]["day"] <= 6 and (len(pairs) == 0 or rng.random() < .25 or True):
            pairs.append((a, b)); used |= {a, b}
    for a, b in pairs: lines[b]["day"] = lines[a]["day"]
    out = []
    for s in by:
        L = sorted([l for l in lines if l["sku"] == s], key=lambda l: l["day"]); evs = sorted(by[s], key=lambda x: x["date"])
        dates = [start + pd.Timedelta(days=l["day"]) for l in L]
        cum = np.cumsum([-x["qty"] for x in evs]); ed = [x["date"] for x in evs]
        # PO pertama harus datang sebelum stok awal terlampaui
        safety = int(round(.6 * mn[s]))
        first_dip = next((ed[i] for i in range(len(evs)) if op[s] - cum[i] < safety), None)
        if first_dip is not None and dates[0] > first_dip: dates[0] = max(start, first_dip - pd.Timedelta(days=1))
        closed = set(pd.to_datetime(CLOSED_DATES)); dates = [_open(d, closed) for d in dates]
        dates = sorted(dates); C = []; prev = 0; m = len(dates)
        for k in range(m):
            nxt = dates[k + 1] if k + 1 < m else pd.Timestamp("2100-01-01")
            idx = [i for i, d in enumerate(ed) if dates[k] <= d < nxt]
            Lk = (max(cum[i] for i in idx) - op[s] + safety) if idx else 0
            ck = max(Lk, prev + 5, int(round(T[s] * (k + 1) / m)))
            ck = min(ck, T[s] - 5 * (m - k - 1)); assert ck >= Lk or k == m - 1, (s, k, ck, Lk)
            if k == m - 1: ck = T[s]
            C.append(ck); prev = ck
        for k in range(m - 1, 0, -1):
            if C[k] - C[k - 1] > 505: C[k - 1] = C[k] - 505
        qs = np.diff([0] + C)
        for d, qv in zip(dates, qs):
            assert (5 if s.startswith("BHN") else 2) <= qv <= 505, (s, qv); out.append(dict(date=d, sku=s, type="Stock In", qty=int(qv), source="Pembelian", notes="", ref=""))
    out.sort(key=lambda x: (x["date"], x["sku"])); po = 0; last = None
    for x in out:
        key = x["date"]
        merged = [p for p in pairs if lines and False]
        po += 1; x["ref"] = f"PO-{po:04d}"
        x["notes"] = "Pembelian bunga satuan" if x["sku"].startswith("BGS") else "Pembelian bahan pendukung"
    # gabungkan nomor PO untuk 11 pasang (tanggal sama, SKU berbeda): baris kedua memakai nomor baris pertama
    seen, remap = {}, {}
    for x in out:
        if x["sku"].startswith("BHN"):
            k = x["date"]
            if k in seen and seen[k][0] != x["sku"] and len(remap) < 11: remap[x["ref"]] = seen[k][1]
            else: seen[k] = (x["sku"], x["ref"])
    for x in out:
        if x["ref"] in remap: x["ref"] = remap[x["ref"]]
    uniq = {r: f"PO-{i+1:04d}" for i, r in enumerate(sorted(set(x["ref"] for x in out)))}
    for x in out: x["ref"] = uniq[x["ref"]]
    return out

def finalize(ev):
    ev = sorted(ev, key=lambda x: (x["date"], ORDER[x["type"]], x["sku"]))
    stock = {t["sku"]: t["opening"] for t in TRACKED}; rows = []; adj = 0
    for i, x in enumerate(ev, 1):
        if x["source"] in ("Susut/Rusak", "Stok Opname"): adj += 1; x["ref"] = f"ADJ-{adj:04d}"
        b = stock[x["sku"]]; a = b + x["qty"]; assert a >= 0, (x["sku"], x["date"], b, x["qty"]); stock[x["sku"]] = a
        rows.append(dict(movement_id=f"MOV-{i:04d}", date=x["date"], sku=x["sku"], product=NAME[x["sku"]], movement_type=x["type"],
                         quantity=x["qty"], stock_before=b, stock_after=a, unit=UNIT[x["sku"]], source=x["source"], notes=x["notes"], reference_id=x["ref"]))
    return pd.DataFrame(rows), stock
