"""Membuat semua figur untuk paper & dashboard -> outputs/figures/*.png.  Jalankan: python src/figures.py"""
import json, numpy as np, pandas as pd, matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from sklearn.metrics import roc_curve, precision_recall_curve
import theme as T, models as M
from features import ROOT, load, build_panel
T.apply(); FIG = ROOT / "outputs/figures"; FIG.mkdir(parents=True, exist_ok=True)
rp = lambda x, pos=None: f"{x/1e6:.0f} jt"
def save(fig, name): fig.savefig(FIG / f"{name}.png"); plt.close(fig)

def main():
    p, s, i, f = load(); ok = s[s.transaction_status == "Completed"]
    # 1 penjualan bulanan
    m = ok.groupby("month").agg(qty=("sales_qty", "sum"), nilai=("net_amount", "sum")); fig, ax = plt.subplots(1, 2, figsize=(9, 3.2))
    ax[0].bar(m.index.str[2:], m.qty, color=T.PINK, width=.7); ax[0].set_title("Kuantitas terjual per bulan"); ax[0].set_ylabel("pcs")
    ax[1].bar(m.index.str[2:], m.nilai, color=T.VIOLET, width=.7); ax[1].set_title("Nilai penjualan bersih per bulan"); ax[1].yaxis.set_major_formatter(rp)
    for a in ax: a.tick_params(axis="x", rotation=45)
    save(fig, "fig01_penjualan_bulanan")
    # 2 arus kas
    c = f[f.is_operational].pivot_table(index="month", columns="transaction_type", values="amount", aggfunc="sum").fillna(0); saldo = f.groupby("month").cash_balance.last()
    fig, ax = plt.subplots(figsize=(9, 3.4)); x = np.arange(len(c)); ax.bar(x - .2, c.Income, .38, color=T.PINK, label="Pemasukan"); ax.bar(x + .2, c.Expense, .38, color=T.VIOLET, label="Pengeluaran")
    ax.plot(x, saldo.values, color=T.TEAL, lw=2, marker="o", ms=5, label="Saldo kas akhir bulan"); ax.set_xticks(x, c.index.str[2:], rotation=45); ax.yaxis.set_major_formatter(rp); ax.legend(ncol=3, loc="upper left"); ax.set_title("Arus kas bulanan dan saldo")
    save(fig, "fig02_arus_kas")
    # 3 top produk
    t = ok.groupby("product").sales_qty.sum().sort_values().tail(10); fig, ax = plt.subplots(figsize=(6.5, 3.6)); ax.barh(t.index, t.values, color=T.PINK, height=.65); ax.set_title("10 produk terlaris (kuantitas, transaksi selesai)")
    for y, v in enumerate(t.values): ax.text(v + 1, y, int(v), va="center", fontsize=8, color=T.INK)
    ax.grid(axis="y", visible=False); save(fig, "fig03_top_produk")
    # 4 kanal x metode bayar
    inc = f[f.category.isin(f[f.transaction_type == "Income"].category.unique()) & (f.transaction_type == "Income")].merge(s[["transaction_id", "sales_channel"]].drop_duplicates("transaction_id"), left_on="reference_id", right_on="transaction_id", how="left", suffixes=("", "_s"))
    pm = inc.groupby(["sales_channel", "payment_method"]).size().unstack(fill_value=0); fig, ax = plt.subplots(figsize=(6.5, 3.2)); pm.plot.bar(ax=ax, stacked=True, color=T.CAT[:4], width=.55, edgecolor="white", linewidth=1.5)
    ax.set_title("Pemasukan per kanal dan metode bayar (jumlah catatan)"); ax.set_xlabel(""); ax.tick_params(axis="x", rotation=0); ax.legend(title="", ncol=4, loc="upper center", bbox_to_anchor=(.5, -.12)); save(fig, "fig04_kanal_pembayaran")
    # 5 komposisi pengeluaran
    e = f[f.transaction_type == "Expense"].groupby("category").amount.sum().sort_values().tail(8); fig, ax = plt.subplots(figsize=(6.5, 3.4)); ax.barh(e.index, e.values, color=T.VIOLET, height=.65); ax.xaxis.set_major_formatter(rp); ax.set_title("Pengeluaran terbesar per kategori"); ax.grid(axis="y", visible=False); save(fig, "fig05_pengeluaran")
    # 6 stok vs minimum
    P = build_panel(); fig, axs = plt.subplots(2, 2, figsize=(9, 5), sharex=True)
    for a, sku in zip(axs.ravel(), ["BGS-MWR", "BHN-KRT", "BHN-PTA", "BHN-KWT"]):
        d = P[P.sku == sku]; a.plot(d.week_start, d.stock_end, color=T.PINK, lw=2); a.axhline(d.min_stock.iloc[0], color=T.VIOLET, ls="--", lw=1.5); a.set_title(sku); a.tick_params(axis="x", rotation=45)
    axs[0, 0].legend(["Stok akhir minggu", "Stok minimum"], loc="upper right"); fig.suptitle("Stok mingguan vs batas minimum (contoh 4 SKU)", x=.01, ha="left", fontweight="bold", fontsize=11); fig.tight_layout(); save(fig, "fig06_stok_vs_minimum")
    # 7 heatmap frekuensi minggu <= minimum
    h = P.pivot(index="sku", columns="week_start", values="stock_end").div(P.groupby("sku").min_stock.first(), axis=0).clip(upper=3)
    fig, ax = plt.subplots(figsize=(9, 3.8)); from matplotlib.colors import LinearSegmentedColormap as L
    im = ax.imshow(h.values, aspect="auto", cmap=L.from_list("g", [T.SEQ[4], T.SEQ[3], T.SEQ[1], "#FFFFFF"]), vmin=0, vmax=3); ax.set_yticks(range(len(h)), h.index); ax.set_xticks(range(0, 52, 4), [d.strftime("%d %b %y") for d in h.columns[::4]], rotation=45)
    ax.grid(False); fig.colorbar(im, ax=ax, label="stok / minimum (gelap = menipis)", shrink=.8); ax.set_title("Peta kondisi stok per SKU per minggu"); save(fig, "fig07_heatmap_stok")
    # 8-10 model
    info = json.load(open(ROOT / "outputs/tables/model_info.json")); tr, te, _ = M.split(P); rb = info["peramalan_terpilih"]; cols = M.SETS[rb["fitur"]]
    reg = M.reg_models()[rb["model"]].fit(tr[cols], tr.target_demand); te = te.assign(pred=np.clip(reg.predict(te[cols]), 0, None))
    g = te.groupby("week_start")[["target_demand", "pred", "roll4_mean"]].sum(); fig, ax = plt.subplots(figsize=(7.5, 3.3))
    ax.plot(g.index, g.target_demand, color=T.PINK, lw=2.2, marker="o", ms=5, label="Aktual"); ax.plot(g.index, g.pred, color=T.VIOLET, lw=2, marker="s", ms=5, label=f"Prediksi {rb['model']}"); ax.plot(g.index, g.roll4_mean, color=T.TEAL, lw=1.6, ls="--", label="Rata-rata 4 minggu")
    ax.set_title("Total kebutuhan minggu depan, 16 SKU (data uji 12 minggu)"); ax.legend(ncol=3, loc="upper left"); ax.tick_params(axis="x", rotation=45); save(fig, "fig08_aktual_vs_prediksi")
    R = pd.read_csv(ROOT / "outputs/tables/10_perbandingan_model_peramalan.csv"); R["lab"] = np.where(R.fitur == "-", R.model, R.model + " | " + R.fitur.str[:1]); R = R.sort_values("MAE", ascending=False)
    fig, ax = plt.subplots(figsize=(7, 4)); col = [T.TEAL if x == "-" else T.PINK for x in R.fitur]; ax.barh(R.lab, R.MAE, color=col, height=.65)
    for y, v in enumerate(R.MAE): ax.text(v + .05, y, f"{v:.2f}", va="center", fontsize=8)
    ax.set_title("MAE peramalan pada data uji (lebih kecil lebih baik)"); ax.grid(axis="y", visible=False); save(fig, "fig09_perbandingan_mae")
    rc = info["risiko_terpilih"]; trc, tec = tr.dropna(subset=["target_risk"]), te.dropna(subset=["target_risk"]); cols_c = M.BASE if rc["fitur"].startswith("Fitur dasar") else M.ENG
    clf = M.clf_models()[rc["model"]].fit(trc[cols_c], trc.target_risk); pr = clf.predict_proba(tec[cols_c])[:, 1]
    fig, ax = plt.subplots(1, 2, figsize=(8.5, 3.4)); fp, tp, _ = roc_curve(tec.target_risk, pr); ax[0].plot(fp, tp, color=T.PINK, lw=2.2); ax[0].plot([0, 1], [0, 1], color=T.MUTED, ls=":"); ax[0].set_title("Kurva ROC"); ax[0].set_xlabel("False positive rate"); ax[0].set_ylabel("Recall")
    pp, rr, _ = precision_recall_curve(tec.target_risk, pr); ax[1].plot(rr, pp, color=T.VIOLET, lw=2.2); ax[1].set_title("Kurva Precision-Recall"); ax[1].set_xlabel("Recall"); ax[1].set_ylabel("Precision"); save(fig, "fig10_kurva_risiko")
    if hasattr(clf, "feature_importances_"):
        imp = pd.Series(clf.feature_importances_, index=cols_c).sort_values().tail(10); fig, ax = plt.subplots(figsize=(6, 3.4)); ax.barh(imp.index, imp.values, color=T.PINK, height=.65); ax.set_title("Fitur terpenting model risiko"); ax.grid(axis="y", visible=False); save(fig, "fig11_fitur_penting")
    return len(list(FIG.glob("*.png")))

if __name__ == "__main__": print(main(), "figur")
