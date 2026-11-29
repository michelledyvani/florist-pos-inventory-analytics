# Frontend RCMS
React + Vite + Tailwind 4 + Axios + Recharts. Tema pink-lavender, mobile-first (diuji 360 px).

```bash
npm ci
npm run dev      # :5173, proxy /api -> http://localhost:4000 (ubah dengan VITE_API_PROXY)
npm test         # 6 tes
npm run build    # keluaran di dist/ (VITE_API_URL untuk API beda domain, VITE_DS_DASHBOARD_URL untuk tombol dashboard)
```
Halaman: Beranda, Kasir, Stok, Pembelian, Nota, Produk, Kas, Laporan, Analitik, Pengguna. Pola umum di `src/ui.jsx`: `Async` (loading/error/kosong), `Toast`, `SubmitButton`, `Modal`.
