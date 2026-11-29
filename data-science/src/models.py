"""Model: (1) peramalan kebutuhan minggu depan per SKU, (2) klasifikasi risiko stok <= minimum minggu depan.
Evaluasi: split berdasarkan waktu (tanpa bocor), 12 minggu terakhir = data uji. Jalankan: python src/models.py"""
import json, pathlib, numpy as np, pandas as pd, joblib
from sklearn.ensemble import RandomForestRegressor, GradientBoostingRegressor, RandomForestClassifier, GradientBoostingClassifier
from sklearn.linear_model import Ridge, LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score, precision_score, recall_score, f1_score, roc_auc_score, average_precision_score
from features import build_panel, ROOT

OUT_T, OUT_M = ROOT / "outputs/tables", ROOT / "models"; OUT_T.mkdir(parents=True, exist_ok=True); OUT_M.mkdir(exist_ok=True)
TEST_WEEKS, SEED = 12, 42
BASE = ["lag1", "lag2", "lag3", "lag4"]
ENG = BASE + ["roll4_mean", "roll4_std", "sales_lag1", "sales_lag2", "inbound_lag1", "stock_start", "stock_ratio", "cover_weeks", "min_stock", "month_num"]
SETS = {"A. Lag permintaan saja": BASE, "B. + rolling & penjualan": BASE + ["roll4_mean", "roll4_std", "sales_lag1", "sales_lag2"], "C. Lengkap (+stok & inbound)": ENG}

def split(P):
    P = P.dropna(subset=["lag4", "roll4_std", "target_demand"]).copy(); P["cover_weeks"] = P.cover_weeks.replace([np.inf, -np.inf], np.nan).fillna(99).clip(upper=99)
    cut = P.week_start.max() - pd.Timedelta(weeks=TEST_WEEKS - 1)
    return P[P.week_start < cut].copy(), P[P.week_start >= cut].copy(), cut

def reg_models():
    return {"Ridge": make_pipeline(StandardScaler(), Ridge(alpha=1.0)), "Random Forest": RandomForestRegressor(300, min_samples_leaf=3, random_state=SEED, n_jobs=-1),
            "Gradient Boosting": GradientBoostingRegressor(random_state=SEED, n_estimators=200, max_depth=3, learning_rate=.05, subsample=.8)}

def clf_models():
    return {"Regresi Logistik": make_pipeline(StandardScaler(), LogisticRegression(max_iter=2000, class_weight="balanced")),
            "Random Forest": RandomForestClassifier(300, min_samples_leaf=3, class_weight="balanced", random_state=SEED, n_jobs=-1),
            "Gradient Boosting": GradientBoostingClassifier(random_state=SEED, n_estimators=150, max_depth=2, learning_rate=.05, subsample=.8)}

def reg_metrics(y, yhat, scale):
    return dict(MAE=mean_absolute_error(y, yhat), RMSE=mean_squared_error(y, yhat) ** .5, R2=r2_score(y, yhat), MAE_relatif=mean_absolute_error(y, yhat) / scale)

def best_threshold(y, pr):
    grid = np.linspace(.1, .9, 33); f = [f1_score(y, pr >= g, zero_division=0) for g in grid]; return float(grid[int(np.argmax(f))])

def main():
    """Pemilihan model & ambang memakai data validasi (8 minggu terakhir pada train); data uji hanya dipakai sekali untuk melapor."""
    P = build_panel(); tr, te, cut = split(P); scale = te.target_demand.mean(); res = []
    vcut = tr.week_start.max() - pd.Timedelta(weeks=7); fit, val = tr[tr.week_start < vcut], tr[tr.week_start >= vcut]
    for nm, yh in [("Naif (= permintaan minggu ini)", te.demand), ("Rata-rata 4 minggu", te.roll4_mean)]:
        res.append(dict(model=nm, fitur="-", **reg_metrics(te.target_demand, yh, scale), MAE_val=np.nan))
    sel = {}
    for fs_name, cols in SETS.items():
        for m_name, mk in reg_models().items():
            mv = mk.fit(fit[cols], fit.target_demand); mae_val = mean_absolute_error(val.target_demand, np.clip(mv.predict(val[cols]), 0, None))
            m = reg_models()[m_name].fit(tr[cols], tr.target_demand); yh = np.clip(m.predict(te[cols]), 0, None)
            res.append(dict(model=m_name, fitur=fs_name, **reg_metrics(te.target_demand, yh, scale), MAE_val=mae_val)); sel[(fs_name, m_name)] = mae_val
    R = pd.DataFrame(res).round(3); R.to_csv(OUT_T / "10_perbandingan_model_peramalan.csv", index=False)
    rb = min(sel, key=sel.get)
    fitc, valc, trc, tec = (d.dropna(subset=["target_risk"]) for d in (fit, val, tr, te)); cres = []; csel = {}
    for fs_name, cols in {"Fitur dasar (lag)": BASE, "Fitur lengkap": ENG}.items():
        for m_name in clf_models():
            mv = clf_models()[m_name].fit(fitc[cols], fitc.target_risk); thr = best_threshold(valc.target_risk, mv.predict_proba(valc[cols])[:, 1])
            f1_val = f1_score(valc.target_risk, mv.predict_proba(valc[cols])[:, 1] >= thr, zero_division=0)
            m = clf_models()[m_name].fit(trc[cols], trc.target_risk); pr = m.predict_proba(tec[cols])[:, 1]; pred = pr >= thr
            cres.append(dict(model=m_name, fitur=fs_name, ambang=round(thr, 2), precision=precision_score(tec.target_risk, pred, zero_division=0), recall=recall_score(tec.target_risk, pred, zero_division=0),
                             F1=f1_score(tec.target_risk, pred, zero_division=0), ROC_AUC=roc_auc_score(tec.target_risk, pr), PR_AUC=average_precision_score(tec.target_risk, pr), F1_val=f1_val))
            csel[(fs_name, m_name)] = (f1_val, thr)
    C = pd.DataFrame(cres).round(3); C.to_csv(OUT_T / "11_perbandingan_model_risiko.csv", index=False)
    cb = max(csel, key=lambda k: csel[k][0]); cols_r = SETS[rb[0]]; cols_c = BASE if cb[0].startswith("Fitur dasar") else ENG
    info = dict(split=dict(train_baris=len(tr), test_baris=len(te), minggu_uji=TEST_WEEKS, mulai_uji=str(cut.date()), minggu_validasi=8, positif_train=int(trc.target_risk.sum()), positif_uji=int(tec.target_risk.sum())),
                peramalan_terpilih=dict(model=rb[1], fitur=rb[0]), risiko_terpilih=dict(model=cb[1], fitur=cb[0], ambang=round(csel[cb][1], 2)))
    full = pd.concat([tr, te]); fl = full.dropna(subset=["target_risk"])
    reg = reg_models()[rb[1]].fit(full[cols_r], full.target_demand); clf = clf_models()[cb[1]].fit(fl[cols_c], fl.target_risk)
    joblib.dump(dict(reg=reg, clf=clf, reg_features=cols_r, clf_features=cols_c, threshold=csel[cb][1]), OUT_M / "rcms_models.joblib")
    (OUT_T / "model_info.json").write_text(json.dumps(info, indent=2, ensure_ascii=False))
    return R, C, info, (tr, te)

if __name__ == "__main__":
    R, C, info, _ = main(); print(R.to_string()); print(C.to_string()); print(info)
