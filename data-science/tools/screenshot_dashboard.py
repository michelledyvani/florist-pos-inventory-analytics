"""Ambil tangkapan layar tiap tab dashboard (butuh dashboard berjalan di port 8765)."""
import pathlib
from playwright.sync_api import sync_playwright
OUT = pathlib.Path(__file__).resolve().parents[1] / "outputs/screenshots"; OUT.mkdir(exist_ok=True)
NAMES = ["ringkasan", "penjualan", "keuangan", "stok_risiko", "prediksi", "kualitas_data"]
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"]); pg = b.new_page(viewport={"width": 1400, "height": 1000})
    pg.goto("http://localhost:8765"); pg.wait_for_selector("text=Dashboard Data Roemah Craft", timeout=60000); pg.wait_for_timeout(3000)
    for i, n in enumerate(NAMES):
        pg.get_by_role('tab').nth(i).click(); pg.wait_for_timeout(2500); pg.screenshot(path=str(OUT / f"dashboard_{i+1}_{n}.png"), full_page=True)
    b.close()
print("ok")
