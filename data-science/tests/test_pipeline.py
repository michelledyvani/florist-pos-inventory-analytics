import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "src"))
import pandas as pd, pytest, pipeline as P

@pytest.fixture(scope="module")
def raw(): return P.load_raw()

def test_validasi_data_simulasi_lulus(raw):
    v = P.validate(raw); assert len(v) == 16 and (v.status == "LULUS").all()

def test_validasi_menangkap_data_kotor(raw):
    bad = {k: d.copy() for k, d in raw.items()}
    bad["Inventory_Movement"].loc[0, "stock_after"] += 5          # melanggar V04
    bad["Sales_Transaction"].loc[0, "sku"] = "SKU-TIDAK-ADA"       # melanggar V02
    bad["Financial_Transaction"].loc[0, "amount"] = -1             # melanggar V08
    v = P.validate(bad).set_index("kode")
    assert v.loc["V04", "status"] == "GAGAL" and v.loc["V02", "status"] == "GAGAL" and v.loc["V08", "status"] == "GAGAL"

def test_cleaning_spasi_duplikat_dan_tipe(raw):
    dirty = {k: d.copy() for k, d in raw.items()}
    s = dirty["Sales_Transaction"]; s.loc[0, "product"] = "  " + str(s.loc[0, "product"]) + "   "
    dirty["Sales_Transaction"] = pd.concat([s, s.iloc[[1]]], ignore_index=True)
    c, log = P.clean(dirty)
    assert len(c["Sales_Transaction"]) == len(raw["Sales_Transaction"])
    assert c["Sales_Transaction"]["product"].iloc[0] == str(raw["Sales_Transaction"]["product"].iloc[0]).strip()
    assert c["Sales_Transaction"].track_inventory.dtype == bool
    assert (log.terdampak > 0).any()

def test_cleaning_tidak_imputasi_dan_rekonsiliasi(raw):
    c, _ = P.clean(raw); f = c["Financial_Transaction"]
    assert (f.reference_id == "TANPA_REFERENSI").sum() == 92 and f.cash_change.sum() == 66_510_000
    assert c["Inventory_Movement"].quantity.sum() + c["Product_Master"].query("track_inventory").opening_stock.sum() == c["Product_Master"].query("track_inventory").current_stock.sum()

def test_kamus_data_lengkap(raw):
    c, _ = P.clean(raw)
    for k, d in c.items():
        assert set(d.columns) == set(P.DICT[k]), (k, set(d.columns) ^ set(P.DICT[k]))
