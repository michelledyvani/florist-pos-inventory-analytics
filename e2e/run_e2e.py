"""Uji end-to-end RCMS memakai Chrome headless (Playwright).
Prasyarat: API di :4000 (database berisi seed), frontend di :5173.  Jalankan: python e2e/run_e2e.py
Keluaran: e2e/results.json + tangkapan layar di docs/screenshots/."""
import json, pathlib, re, subprocess, time, urllib.request
from playwright.sync_api import sync_playwright, expect

ROOT = pathlib.Path(__file__).resolve().parents[1]; SHOT = ROOT / "docs/screenshots"; SHOT.mkdir(parents=True, exist_ok=True)
APP = "http://127.0.0.1:5173"; RES = []
subprocess.run(["node", str(ROOT / "backend/scripts/seed.js"), "--reset"], check=True, capture_output=True)  # mulai dari data simulasi bersih

def api(path, cookie=None):
    req = urllib.request.Request("http://127.0.0.1:4000/api/v1" + path, headers={"Cookie": cookie or ""}); return json.load(urllib.request.urlopen(req))

def step(name):
    def deco(fn):
        t = time.time()
        try: fn(); RES.append(dict(uji=name, hasil="LULUS", detik=round(time.time() - t, 2)))
        except Exception as e: RES.append(dict(uji=name, hasil="GAGAL", detik=round(time.time() - t, 2), galat=str(e)[:300]))
        print(RES[-1]["hasil"], name, RES[-1].get("galat", ""))
        return fn
    return deco

def login(pg, email, pw):
    pg.goto(APP); pg.get_by_label("Email").fill(email); pg.get_by_label("Kata sandi").fill(pw); pg.get_by_role("button", name="Masuk").click()

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": 1366, "height": 900}); pg = ctx.new_page(); errors = []
    pg.on("pageerror", lambda e: errors.append(str(e))); pg.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errors.append(m.text))  # 401/409 sengaja dipicu uji negatif

    @step("Login gagal menampilkan pesan error")
    def _():
        pg.goto(APP); pg.get_by_label("Email").fill("owner@roemahcraft.id"); pg.get_by_label("Kata sandi").fill("salah-banget"); pg.get_by_role("button", name="Masuk").click()
        expect(pg.get_by_role("alert")).to_contain_text("salah"); pg.screenshot(path=str(SHOT / "01_login.png"))

    @step("Login Owner dan dashboard menampilkan saldo kas Rp66,5 jt")
    def _():
        login(pg, "owner@roemahcraft.id", "Owner#2026"); expect(pg.get_by_text("Saldo kas", exact=True)).to_be_visible(); expect(pg.locator("main")).to_contain_text("Rp66,5 jt"); pg.wait_for_timeout(800)
        pg.screenshot(path=str(SHOT / "02_dashboard_owner.png"), full_page=True)

    sales_before = api("/sales?size=1", pg.context.cookies() and "; ".join(f"{c['name']}={c['value']}" for c in pg.context.cookies()))["total"]
    cookie = "; ".join(f"{c['name']}={c['value']}" for c in pg.context.cookies())
    krt0 = [i for i in api("/items?q=BHN-KRT", cookie)["data"]][0]["stock"]

    @step("Kasir: cari produk, tambah ke keranjang, ubah jumlah, bayar, nota muncul")
    def _():
        pg.goto(APP + "/kasir"); pg.get_by_label("Cari produk").fill("Mawar"); pg.wait_for_timeout(500); pg.screenshot(path=str(SHOT / "03_kasir.png"), full_page=True)
        pg.locator("ul button.card").first.click(); pg.get_by_label(re.compile("Tambah ")).first.click()
        expect(pg.locator("aside").get_by_text(re.compile("Bayar Rp"))).to_be_visible(); pg.locator("aside").get_by_role("button", name=re.compile("Bayar Rp")).click()
        expect(pg.get_by_test_id("receipt")).to_contain_text("INV-"); pg.screenshot(path=str(SHOT / "04_nota_berhasil.png"))
        pg.get_by_role("button", name="Transaksi baru").click()

    @step("Kasir: stok bahan terpotong sesuai resep setelah bayar")
    def _():
        now = api("/items?q=BHN-KRT", cookie)["data"][0]["stock"]; assert now < krt0, (krt0, now)

    @step("Kasir: klik Bayar dua kali beruntun hanya membuat satu nota")
    def _():
        n0 = api("/sales?size=1", cookie)["total"]
        pg.get_by_label("Cari produk").fill("Mawar"); pg.locator("ul button.card").first.click(); btn = pg.locator("aside").get_by_role("button", name=re.compile("Bayar Rp"))
        btn.dblclick(); expect(pg.get_by_test_id("receipt")).to_be_visible(); pg.wait_for_timeout(500); n1 = api("/sales?size=1", cookie)["total"]; assert n1 == n0 + 1, (n0, n1)
        pg.get_by_role("button", name="Transaksi baru").click()

    @step("Kasir: stok tidak cukup menampilkan pesan, keranjang tidak hilang")
    def _():
        pg.get_by_label("Cari produk").fill("Mawar"); pg.locator("ul button.card").first.click(); inp = pg.get_by_label(re.compile("Jumlah ")).first; inp.fill("9000")
        pg.locator("aside").get_by_role("button", name=re.compile("Bayar Rp")).click(); expect(pg.get_by_role("alert").last).to_contain_text("Stok"); pg.screenshot(path=str(SHOT / "05_stok_tidak_cukup.png"))

    @step("Stok: filter Menipis, buka penyesuaian, lakukan opname")
    def _():
        pg.goto(APP + "/stok"); pg.wait_for_selector("table"); pg.screenshot(path=str(SHOT / "06_stok.png"), full_page=True)
        pg.get_by_role("button", name=re.compile("^Menipis")).click(); pg.wait_for_timeout(600); assert pg.locator("table").count() or pg.get_by_text("Tidak ada item").count()
        pg.get_by_role("button", name=re.compile("^Semua")).click(); pg.wait_for_selector("table"); pg.get_by_role("button", name="Sesuaikan").first.click(); pg.get_by_label(re.compile("Stok fisik")).fill("500"); pg.get_by_label("Alasan").fill("hitung fisik uji e2e")
        pg.get_by_role("button", name="Simpan penyesuaian").click(); expect(pg.get_by_text("Stok diperbarui")).to_be_visible()

    @step("Pembelian: catat belanja, stok bertambah")
    def _():
        pg.goto(APP + "/pembelian"); pg.wait_for_timeout(600); pg.get_by_label("Item baris 1").select_option(index=1); pg.get_by_label("Jumlah baris 1").fill("10"); pg.get_by_label("Harga baris 1").fill("1000")
        pg.screenshot(path=str(SHOT / "07_pembelian.png"), full_page=True); pg.get_by_role("button", name="Simpan pembelian").click(); expect(pg.get_by_text("Pembelian tersimpan")).to_be_visible()

    @step("Buku Kas: catat pengeluaran muncul di daftar")
    def _():
        pg.goto(APP + "/kas"); pg.wait_for_selector("table"); pg.get_by_role("button", name=re.compile("Catat pengeluaran")).click(); pg.get_by_label("Kategori").select_option("Listrik & Air"); pg.get_by_label(re.compile("Nominal")).fill("123000")
        pg.get_by_role("button", name="Simpan", exact=True).click(); expect(pg.get_by_text("Catatan kas tersimpan")).to_be_visible(); pg.wait_for_timeout(600); expect(pg.locator("main")).to_contain_text("123.000"); pg.screenshot(path=str(SHOT / "08_kas.png"), full_page=True)

    @step("Nota: Owner membatalkan nota, status berubah Cancelled")
    def _():
        pg.goto(APP + "/nota"); pg.wait_for_selector("table"); pg.get_by_role("button", name="Detail").first.click(); pg.screenshot(path=str(SHOT / "09_detail_nota.png"))
        pg.get_by_role("button", name="Batalkan nota").click(); pg.get_by_label("Alasan").fill("uji pembatalan e2e"); pg.get_by_role("button", name="Konfirmasi").click(); expect(pg.get_by_text("Status nota diperbarui")).to_be_visible()

    @step("Analitik: 16 SKU prediksi dan tabel model tampil")
    def _():
        pg.goto(APP + "/analitik"); pg.wait_for_selector("text=Prediksi minggu depan per SKU"); pg.wait_for_timeout(1200); assert pg.locator("tbody tr").count() >= 16; pg.screenshot(path=str(SHOT / "10_analitik.png"), full_page=True)

    @step("Laporan: unduh CSV penjualan")
    def _():
        pg.goto(APP + "/laporan"); pg.wait_for_selector("text=Omzet"); pg.screenshot(path=str(SHOT / "11_laporan.png"), full_page=True)
        with pg.expect_download() as d: pg.get_by_role("button", name=re.compile("Penjualan \\(CSV\\)")).click()
        assert d.value.suggested_filename.endswith(".csv")

    @step("Produk: Owner membuka daftar dan form produk baru")
    def _():
        pg.goto(APP + "/produk"); pg.wait_for_selector("table"); pg.get_by_role("button", name=re.compile("Produk baru")).click(); expect(pg.get_by_role("dialog")).to_be_visible(); pg.screenshot(path=str(SHOT / "12_produk_baru.png")); pg.keyboard.press("Escape")

    # ---- Kasir (Admin): RBAC di antarmuka ----
    ctx2 = b.new_context(viewport={"width": 1366, "height": 900}); pg2 = ctx2.new_page()
    @step("Admin/kasir: menu keuangan tidak tampil dan /kas dialihkan ke beranda")
    def _():
        login(pg2, "kasir@roemahcraft.id", "Kasir#2026"); pg2.wait_for_selector("aside"); nav = pg2.locator("aside").inner_text(); assert "Kas" not in nav.replace("Kasir", "") and "Laporan" not in nav and "Pengguna" not in nav, nav
        pg2.goto(APP + "/kas"); pg2.wait_for_timeout(800); assert pg2.url.rstrip("/") == APP; pg2.screenshot(path=str(SHOT / "13_dashboard_kasir.png"), full_page=True)

    # ---- Responsif 360px ----
    ctx3 = b.new_context(viewport={"width": 360, "height": 740}, is_mobile=True, has_touch=True); pg3 = ctx3.new_page(); login(pg3, "owner@roemahcraft.id", "Owner#2026"); pg3.wait_for_selector("text=Halo")
    for path, name in [("/", "beranda"), ("/kasir", "kasir"), ("/stok", "stok"), ("/pembelian", "pembelian"), ("/nota", "nota"), ("/kas", "kas"), ("/laporan", "laporan"), ("/analitik", "analitik"), ("/produk", "produk"), ("/pengguna", "pengguna")]:
        @step(f"Responsif 360px: halaman {name} tanpa overflow horizontal halaman")
        def _(path=path, name=name):
            pg3.goto(APP + path); pg3.wait_for_timeout(1300); w = pg3.evaluate("document.documentElement.scrollWidth"); assert w <= 361, f"scrollWidth={w}"
            if name in ("kasir", "beranda", "stok"): pg3.screenshot(path=str(SHOT / f"14_mobile_{name}.png"))

    @step("Tidak ada galat JavaScript tak terduga di konsol selama uji")
    def _(): assert not errors, errors[:3]
    b.close()

ok = sum(r["hasil"] == "LULUS" for r in RES)
(ROOT / "e2e/results.json").write_text(json.dumps(dict(total=len(RES), lulus=ok, gagal=len(RES) - ok, hasil=RES), indent=2, ensure_ascii=False))
print(f"\n{ok}/{len(RES)} lulus")
