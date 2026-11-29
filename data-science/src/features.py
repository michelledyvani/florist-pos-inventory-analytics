"""Panel mingguan SKU x minggu untuk model prediksi permintaan dan risiko stok menipis."""
import pathlib, numpy as np, pandas as pd
ROOT = pathlib.Path(__file__).resolve().parents[1]; PROC = ROOT / "data/processed"
DEMAND_SRC = ["Penjualan", "Pemakaian Produksi"]

def load():
    rd = lambda n, **k: pd.read_csv(PROC / f"{n}_clean.csv", **k)
    return (rd("product_master"), rd("sales_transaction", parse_dates=["date", "week_start"]),
            rd("inventory_movement", parse_dates=["date", "week_start"]), rd("financial_transaction", parse_dates=["date", "week_start"]))

def build_panel():
    p, s, i, f = load(); tr = p[p.track_inventory].set_index("sku")
    weeks = pd.date_range(i.week_start.min(), i.week_start.max(), freq="7D"); i = i.sort_values(["date", "movement_id"])
    end = i.groupby(["sku", "week_start"]).stock_after.last().unstack().reindex(columns=weeks).T.ffill().T
    end = end.apply(lambda r: r.fillna(tr.opening_stock[r.name]), axis=1)
    piv = lambda m, src, sign=1: sign * i[i.source.isin(src)].groupby(["sku", "week_start"]).quantity.sum().unstack().reindex(index=tr.index, columns=weeks).fillna(0)
    dem = piv(None, DEMAND_SRC, -1); buy = piv(None, ["Pembelian"])
    ok = s[s.transaction_status == "Completed"]
    sales_w = ok.groupby("week_start").sales_qty.sum().reindex(weeks).fillna(0); txn_w = ok.groupby("week_start").transaction_id.nunique().reindex(weeks).fillna(0)
    rows = []
    for sku in tr.index:
        d = pd.DataFrame({"week_start": weeks, "sku": sku, "demand": dem.loc[sku].values, "stock_end": end.loc[sku].values, "inbound": buy.loc[sku].values,
                          "sales_qty_all": sales_w.values, "txn_all": txn_w.values, "min_stock": tr.minimum_stock[sku], "unit": tr.unit[sku]})
        d["stock_start"] = d.stock_end.shift(1).fillna(tr.opening_stock[sku])
        for k in (1, 2, 3, 4): d[f"lag{k}"] = d.demand.shift(k)
        d["roll4_mean"] = d.demand.shift(1).rolling(4).mean(); d["roll4_std"] = d.demand.shift(1).rolling(4).std()
        d["sales_lag1"] = d.sales_qty_all.shift(1); d["sales_lag2"] = d.sales_qty_all.shift(2); d["inbound_lag1"] = d.inbound.shift(1)
        d["stock_ratio"] = d.stock_end / d.min_stock; d["cover_weeks"] = d.stock_end / d.roll4_mean.replace(0, np.nan)
        d["month_num"] = d.week_start.dt.month; d["week_no"] = np.arange(len(d))
        d["target_demand"] = d.demand.shift(-1)                           # kebutuhan minggu depan
        d["target_risk"] = (d.stock_end.shift(-1) <= d.min_stock).astype(float)  # stok akhir minggu depan <= minimum
        d.loc[d.index[-1], ["target_demand", "target_risk"]] = np.nan
        rows.append(d)
    return pd.concat(rows, ignore_index=True)

if __name__ == "__main__":
    P = build_panel(); print(P.shape, P.target_risk.mean().round(3)); print(P.groupby("sku").target_risk.mean().round(2).to_dict())
