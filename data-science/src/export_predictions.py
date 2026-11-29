"""Ekspor prediksi minggu depan per SKU untuk dipakai web app dan dashboard -> outputs/predictions/."""
import json, joblib, numpy as np, pandas as pd
from features import build_panel, ROOT
def main():
    P = build_panel(); M = joblib.load(ROOT / "models/rcms_models.joblib"); last = P[P.week_start == P.week_start.max()].copy()
    last["cover_weeks"] = last.cover_weeks.replace([np.inf, -np.inf], np.nan).fillna(99).clip(upper=99)
    last["prediksi_kebutuhan"] = np.clip(M["reg"].predict(last[M["reg_features"]]), 0, None).round(1)
    last["probabilitas_risiko"] = M["clf"].predict_proba(last[M["clf_features"]])[:, 1].round(3)
    last["risiko_menipis"] = last.probabilitas_risiko >= M["threshold"]
    last["saran_beli"] = np.where(last.risiko_menipis, np.ceil(np.clip(last.prediksi_kebutuhan * 2 - last.stock_end + last.min_stock, 0, None)), 0).astype(int)
    out = last[["sku", "unit", "stock_end", "min_stock", "prediksi_kebutuhan", "probabilitas_risiko", "risiko_menipis", "saran_beli"]].rename(columns={"stock_end": "stok_terakhir", "min_stock": "stok_minimum"}).sort_values("probabilitas_risiko", ascending=False)
    out[["stok_terakhir", "stok_minimum"]] = out[["stok_terakhir", "stok_minimum"]].astype(int)
    d = ROOT / "outputs/predictions"; d.mkdir(parents=True, exist_ok=True); out.to_csv(d / "prediksi_minggu_depan.csv", index=False)
    meta = dict(minggu_dasar=str(P.week_start.max().date()), sumber="dataset simulasi", ambang=round(float(M["threshold"]), 2), catatan="saran_beli = 2x prediksi kebutuhan - stok + minimum (aturan sederhana, bukan optimasi)")
    (d / "prediksi_minggu_depan.json").write_text(json.dumps(dict(meta=meta, items=out.to_dict("records")), indent=2, ensure_ascii=False)); return out
if __name__ == "__main__": print(main().to_string())
