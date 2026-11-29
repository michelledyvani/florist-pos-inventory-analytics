"""Memastikan dataset simulasi cocok dengan angka yang dicetak notebook 01 dan 03 (bukan klaim tentang data asli)."""
import sys, pathlib, pandas as pd, pytest
sys.path.insert(0, str(pathlib.Path(__file__).parents[1] / "src" / "sim"))
from targets import *
X = pathlib.Path(__file__).parents[1] / "data" / "raw" / "Roemah_Craft_Dataset_SIMULASI.xlsx"

@pytest.fixture(scope="module")
def d():
    return {n: pd.read_excel(X, n) for n in ["Product_Master", "Sales_Transaction", "Inventory_Movement", "Financial_Transaction"]}

def test_shapes(d):
    assert [d[k].shape for k in d] == [(61, 18), (1303, 19), (1021, 12), (1997, 9)]

def test_sales_status_channel_months(d):
    s = d["Sales_Transaction"]; c = s[s.transaction_status == "Completed"]
    assert s.transaction_status.value_counts().to_dict() == STATUS
    assert s.sales_channel.value_counts().to_dict() == CHANNEL_ALL
    assert c.groupby("sales_channel").agg(n=("transaction_id", "nunique"), q=("sales qty", "sum")).apply(tuple, axis=1).to_dict() == {k: v for k, v in CHANNEL_COMPLETED.items()}
    m = c.groupby(c.date.dt.strftime("%Y-%m")).agg(q=("sales qty", "sum"), n=("transaction_id", "nunique"))
    assert m.q.tolist() == SALES_QTY and m.n.tolist() == SALES_TXN
    assert s.date.nunique() == 351 and s.sku.nunique() == 49 and s["product"].nunique() == 13

def test_top_products(d):
    s = d["Sales_Transaction"]; c = s[s.transaction_status == "Completed"]
    g = c.groupby("product").agg(q=("sales qty", "sum"), n=("transaction_id", "nunique"))
    for p, (q, n) in PRODUCT_COMPLETED.items(): assert (g.loc[p, "q"], g.loc[p, "n"]) == (q, n), p

def test_finance_totals(d):
    f = d["Financial_Transaction"]
    assert f.transaction_type.value_counts().to_dict() == {"Income": 1265, "Expense": 731, "Initial Capital": 1}
    assert f[f.transaction_type == "Income"].amount.sum() == 354942500 and f[f.transaction_type == "Expense"].amount.sum() == 308432500
    assert f.cash_balance.iloc[-1] == CLOSING_BALANCE and f.reference_id.isna().sum() == 92
    assert f.payment_method.value_counts().to_dict() == PAYMENT and f.category.nunique() == 20 and f.date.nunique() == 351

def test_finance_categories_monthly(d):
    f = d["Financial_Transaction"]; f = f[f.transaction_type != "Initial Capital"]; f["m"] = f.date.dt.strftime("%Y-%m")
    for cat, (n, tot) in INCOME_CAT.items():
        x = f[f.category == cat]; assert (len(x), x.amount.sum()) == (n, tot), cat
    for cat, (n, ms) in EXPENSE.items():
        x = f[f.category == cat]; assert len(x) == n, cat
        assert x.groupby("m").amount.sum().reindex(MONTHS, fill_value=0).tolist() == ms, cat
    assert f[f.transaction_type == "Income"].groupby("m").amount.sum().tolist() == CASH_IN

def test_running_balance(d):
    f = d["Financial_Transaction"].sort_values(["date", "transaction_id"])
    sign = f.transaction_type.map({"Income": 1, "Initial Capital": 1, "Expense": -1})
    assert ((sign * f.amount).cumsum() == f.cash_balance).all() and (f.amount > 0).all()

def test_inventory(d):
    i = d["Inventory_Movement"]
    assert i.groupby("movement_type").quantity.agg(["count", "sum"]).apply(tuple, axis=1).to_dict() == {"Adjustment": (134, -286), "Stock In": (172, 19693), "Stock Out": (715, -19147)}
    assert i.groupby("source").size().to_dict() == {"Pembelian": 172, "Pemakaian Produksi": 582, "Penjualan": 133, "Stok Opname": 6, "Susut/Rusak": 128}
    assert (i.stock_before + i.quantity == i.stock_after).all() and (i.stock_after >= 0).all() and i.sku.nunique() == 16 and i["product"].nunique() == 13
    assert i.quantity.min() == -350 and i[i.movement_type == "Adjustment"].quantity.agg(["min", "max"]).tolist() == [-9, 2]
    sales_ids = set(d["Sales_Transaction"].transaction_id)
    assert i[i.source == "Penjualan"].reference_id.isin(sales_ids).all()

def test_product_master(d):
    p = d["Product_Master"]
    assert p.group.value_counts().to_dict() == {"Buket": 33, "Jasa Dekorasi": 5, "Bloombox": 4, "Bunga Satuan": 4, "Sewa": 3, "Bahan Pendukung": 12}
    assert p.opening_stock.sum() == OPENING_SUM and p.current_stock.sum() == CURRENT_SUM and p["sales qty"].sum() == 1785
    assert (p["track inventory"] == "Yes").sum() == 16
