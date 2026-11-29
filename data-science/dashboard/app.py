"""Dashboard Data Science Roemah Craft (Streamlit). Jalankan: streamlit run dashboard/app.py"""
import sys, pathlib, io, tempfile
ROOT = pathlib.Path(__file__).resolve().parents[1]; sys.path.insert(0, str(ROOT / "src"))
import pandas as pd, numpy as np, streamlit as st, plotly.express as px, plotly.graph_objects as go
import theme as T, pipeline as P
from features import build_panel

st.set_page_config(page_title="Roemah Craft · Dashboard Data", page_icon="🌸", layout="wide")
st.markdown(f"""<style>
.stApp {{ background:{T.PINK_BG}; }} h1,h2,h3 {{ color:{T.INK}; }}
[data-testid="stSidebar"] {{ background:#FFE9F2; }}
.kpi {{ min-height:92px; background:white; border:1px solid {T.GRID}; border-radius:18px; padding:14px 18px; box-shadow:0 2px 8px #F9C5D955; }}
.kpi .l {{ color:{T.MUTED}; font-size:.8rem; }} .kpi .v {{ color:{T.PINK}; font-size:1.45rem; font-weight:700; }}
.badge {{ background:#FDE7F0; color:{T.PINK}; border-radius:999px; padding:2px 10px; font-size:.75rem; font-weight:600; }}
</style>""", unsafe_allow_html=True)
FONT = dict(family="Inter, sans-serif", color=T.INK)
def style(fig, h=340):
    fig.update_layout(template="simple_white", height=h, margin=dict(l=10, r=10, t=40, b=10), font=FONT, paper_bgcolor="white", plot_bgcolor="white", legend=dict(orientation="h", y=-.2), colorway=T.CAT)
    fig.update_xaxes(gridcolor=T.GRID); fig.update_yaxes(gridcolor=T.GRID); return fig
def kpi(col, label, value): col.markdown(f'<div class="kpi"><div class="l">{label}</div><div class="v">{value}</div></div>', unsafe_allow_html=True)
def rp(v):
    a = abs(v); s = "-" if v < 0 else ""
    if a >= 1e9: return f"{s}Rp{a/1e9:.2f} M".replace(".", ",")
    if a >= 1e6: return f"{s}Rp{a/1e6:.1f} jt".replace(".", ",")
    return f"{s}Rp{a:,.0f}".replace(",", ".")
num = lambda v: f"{v:,.0f}".replace(",", ".")

@st.cache_data(show_spinner=False)
def load_default():
    p, s, i, f = (pd.read_csv(ROOT / f"data/processed/{n}_clean.csv") for n in ["product_master", "sales_transaction", "inventory_movement", "financial_transaction"])
    for d in (s, i, f): d["date"] = pd.to_datetime(d["date"])
    return p, s, i, f, False

st.sidebar.markdown("## 🌸 Roemah Craft")
up = st.sidebar.file_uploader("Unggah dataset .xlsx (4 sheet yang sama)", type=["xlsx"])
if up:
    try:
        with tempfile.NamedTemporaryFile(suffix=".xlsx", delete=False) as tmp: tmp.write(up.getvalue())
        raw = P.load_raw(tmp.name); val_up = P.validate(raw); cl, _ = P.clean(raw); p, s, i, f = (cl[k] for k in P.SHEETS); is_sim = False
        st.sidebar.success(f"Berkas dibaca: {len(s)} baris penjualan.")
    except Exception as e:
        st.sidebar.error(f"Berkas tidak sesuai skema: {e}"); p, s, i, f, is_sim = load_default(); val_up = None
else:
    p, s, i, f, is_sim = load_default(); val_up = None
st.sidebar.caption("Tanpa unggahan, dashboard memakai **dataset simulasi** bawaan." if not up else "Memakai data unggahan.")
months = sorted(s.month.unique()); m_range = st.sidebar.select_slider("Rentang bulan", options=months, value=(months[0], months[-1]))
channels = st.sidebar.multiselect("Kanal", sorted(s.sales_channel.unique()), default=sorted(s.sales_channel.unique()))
groups = st.sidebar.multiselect("Kelompok produk", sorted(s.group.unique()), default=sorted(s.group.unique()))
sm = s[(s.month >= m_range[0]) & (s.month <= m_range[1]) & s.sales_channel.isin(channels) & s.group.isin(groups)]; ok = sm[sm.transaction_status == "Completed"]
fm = f[(f.month >= m_range[0]) & (f.month <= m_range[1])]

st.title("Dashboard Data Roemah Craft 🌸")
if not up: st.markdown('<span class="badge">DATA SIMULASI</span> Angka di sini hasil simulasi, bukan transaksi asli.', unsafe_allow_html=True)
tabs = st.tabs(["Ringkasan", "Penjualan", "Keuangan", "Stok & Risiko", "Prediksi", "Kualitas Data"])

with tabs[0]:
    inc = fm[fm.transaction_type == "Income"].amount.sum(); exp = fm[fm.transaction_type == "Expense"].amount.sum(); c = st.columns(5)
    kpi(c[0], "Pemasukan", rp(inc)); kpi(c[1], "Pengeluaran", rp(exp)); kpi(c[2], "Laba/rugi kas", rp(inc - exp)); kpi(c[3], "Transaksi selesai", num(ok.transaction_id.nunique())); kpi(c[4], "Saldo kas akhir periode", rp(f[f.month <= m_range[1]].sort_values(["date", "transaction_id"]).cash_balance.iloc[-1]))
    mm = ok.groupby("month").agg(Kuantitas=("sales_qty", "sum")).reset_index(); fig = px.bar(mm, x="month", y="Kuantitas", title="Kuantitas terjual per bulan", color_discrete_sequence=[T.PINK], labels={"month": "Bulan"}); st.plotly_chart(style(fig), width="stretch")
    st.caption("Laba/rugi kas = pemasukan − pengeluaran operasional. Modal awal bukan pemasukan, dan ini bukan HPP/akuntansi penuh.")
with tabs[1]:
    a, b = st.columns(2); t = ok.groupby("product").sales_qty.sum().nlargest(10).sort_values().reset_index()
    a.plotly_chart(style(px.bar(t, x="sales_qty", y="product", orientation="h", title="10 produk terlaris", color_discrete_sequence=[T.PINK], labels={"sales_qty": "Kuantitas", "product": ""})), width="stretch")
    ch = ok.groupby("sales_channel").net_amount.sum().reset_index(); b.plotly_chart(style(px.pie(ch, names="sales_channel", values="net_amount", hole=.55, title="Nilai penjualan per kanal", color_discrete_sequence=[T.PINK, T.VIOLET])), width="stretch")
    dw = ok.groupby("dow").sales_qty.sum().reindex(range(7)).fillna(0); st.plotly_chart(style(px.bar(x=["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"], y=dw.values, title="Kuantitas per hari dalam minggu", color_discrete_sequence=[T.VIOLET], labels={"x": "", "y": "Kuantitas"}), 280), width="stretch")
    st.dataframe(sm.groupby("transaction_status").size().rename("jumlah").reset_index(), hide_index=True)
with tabs[2]:
    cf = fm[fm.is_operational].pivot_table(index="month", columns="transaction_type", values="amount", aggfunc="sum").fillna(0).reset_index()
    fig = go.Figure([go.Bar(x=cf.month, y=cf.get("Income", 0), name="Pemasukan", marker_color=T.PINK), go.Bar(x=cf.month, y=cf.get("Expense", 0), name="Pengeluaran", marker_color=T.VIOLET)]); fig.update_layout(barmode="group", title="Arus kas bulanan")
    st.plotly_chart(style(fig), width="stretch")
    ex = fm[fm.transaction_type == "Expense"].groupby("category").amount.sum().nlargest(8).sort_values().reset_index(); st.plotly_chart(style(px.bar(ex, x="amount", y="category", orientation="h", title="Pengeluaran terbesar", color_discrete_sequence=[T.VIOLET], labels={"amount": "Rp", "category": ""})), width="stretch")
    bal = f.sort_values(["date", "transaction_id"]); st.plotly_chart(style(px.line(bal, x="date", y="cash_balance", title="Saldo kas berjalan", color_discrete_sequence=[T.TEAL])), width="stretch")
with tabs[3]:
    @st.cache_data(show_spinner=False)
    def panel(): return build_panel()
    try:
        Pn = panel(); sku = st.selectbox("Pilih SKU", sorted(Pn.sku.unique())); d = Pn[Pn.sku == sku]
        fig = go.Figure([go.Scatter(x=d.week_start, y=d.stock_end, name="Stok akhir minggu", line=dict(color=T.PINK, width=3)), go.Scatter(x=d.week_start, y=[d.min_stock.iloc[0]] * len(d), name="Stok minimum", line=dict(color=T.VIOLET, dash="dash"))]); fig.update_layout(title=f"Stok vs minimum · {sku}")
        st.plotly_chart(style(fig), width="stretch")
        frek = Pn.groupby("sku").agg(minggu_di_bawah_minimum=("target_risk", "sum")).sort_values("minggu_di_bawah_minimum", ascending=False).reset_index(); st.dataframe(frek, hide_index=True)
    except Exception as e: st.info(f"Panel stok memakai data bawaan; tidak tersedia untuk berkas ini ({e}).")
with tabs[4]:
    pr = ROOT / "outputs/predictions/prediksi_minggu_depan.csv"
    if pr.exists():
        d = pd.read_csv(pr); st.subheader("Prediksi minggu depan per SKU"); st.caption("Dibuat model terpilih di notebook 03. Saran beli = aturan sederhana, bukan optimasi.")
        st.dataframe(d.style.format({"probabilitas_risiko": "{:.1%}", "stok_terakhir": "{:,.0f}", "stok_minimum": "{:,.0f}", "prediksi_kebutuhan": "{:,.1f}"}), hide_index=True, width="stretch")
        fig = px.bar(d.sort_values("probabilitas_risiko"), x="probabilitas_risiko", y="sku", orientation="h", title="Probabilitas stok ≤ minimum minggu depan", color_discrete_sequence=[T.PINK], labels={"probabilitas_risiko": "Probabilitas", "sku": ""}); st.plotly_chart(style(fig, 420), width="stretch")
        st.download_button("Unduh prediksi (CSV)", d.to_csv(index=False), "prediksi_minggu_depan.csv", "text/csv")
    for n, cap in [("10_perbandingan_model_peramalan", "Perbandingan model peramalan (data uji)"), ("11_perbandingan_model_risiko", "Perbandingan model risiko (data uji)")]:
        st.subheader(cap); st.dataframe(pd.read_csv(ROOT / f"outputs/tables/{n}.csv"), hide_index=True, width="stretch")
with tabs[5]:
    v = val_up if val_up is not None else pd.read_csv(ROOT / "outputs/tables/03_hasil_validasi.csv")
    st.metric("Aturan validasi lulus", f"{(v.status == 'LULUS').sum()} / {len(v)}"); st.dataframe(v, hide_index=True, width="stretch")
    if val_up is None: st.subheader("Log cleaning"); st.dataframe(pd.read_csv(ROOT / "outputs/tables/04_log_cleaning.csv").query("terdampak > 0"), hide_index=True, width="stretch")
