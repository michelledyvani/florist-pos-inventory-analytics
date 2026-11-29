import { useState } from 'react';
import { api, errMsg } from '../api.js';
import { Async, PageHeader, Stat, Field, Table, useFetch, useToast } from '../ui.jsx';
import { rp, num, todayStr, monthStart } from '../format.js';

async function download(path, params, name, toast) {
  try {
    const r = await api.get(path, { params: { ...params, format: 'csv' }, responseType: 'blob' });
    const url = URL.createObjectURL(r.data), a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
    toast('Berkas CSV diunduh');
  } catch (e) { toast(errMsg(e), 'err'); }
}

export default function Laporan() {
  const toast = useToast(); const [from, setFrom] = useState(monthStart()), [to, setTo] = useState(todayStr());
  const sales = useFetch(async () => (await api.get('/reports/sales', { params: { from, to } })).data.data, [from, to]);
  const stock = useFetch(async () => (await api.get('/reports/stock')).data.data, []);
  const p = { from, to };
  return (
    <>
      <PageHeader title="Laporan 📊" subtitle="Ringkasan dan unduhan CSV (bisa dibuka di Excel / Google Sheets)." />
      <div className="mb-4 flex flex-wrap items-end gap-3"><Field label="Dari"><input type="date" className="input" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></Field><Field label="Sampai"><input type="date" className="input" value={to} min={from} max={todayStr()} onChange={(e) => setTo(e.target.value)} /></Field></div>
      <div className="mb-5 flex flex-wrap gap-2">
        <button className="btn btn-primary" onClick={() => download('/reports/sales', p, `laporan_penjualan_${from}_${to}.csv`, toast)}>⬇️ Penjualan (CSV)</button>
        <button className="btn btn-soft" onClick={() => download('/reports/cashbook', p, `buku_kas_${from}_${to}.csv`, toast)}>⬇️ Buku kas (CSV)</button>
        <button className="btn btn-ghost" onClick={() => download('/reports/stock', {}, 'laporan_stok.csv', toast)}>⬇️ Stok saat ini (CSV)</button>
      </div>
      <Async q={sales}>{(s) => (
        <div className="mb-5 space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat label="Omzet (selesai)" value={rp(s.ringkasan.omzet)} /><Stat label="Nota selesai" value={num(s.ringkasan.selesai)} tone="green" /><Stat label="Dibatalkan" value={num(s.ringkasan.batal)} tone="lilac" /><Stat label="Refund" value={num(s.ringkasan.refund)} tone="lilac" /></div>
          <div className="card p-4"><h2 className="mb-2 font-extrabold">10 produk terlaris pada periode</h2>{s.produk_terlaris.length === 0 ? <p className="text-sm text-plum-soft">Belum ada penjualan pada rentang ini.</p> : <Table head={['Produk', 'Qty', 'Nilai']}>{s.produk_terlaris.map((t) => <tr key={t.produk}><td className="td font-bold">{t.produk}</td><td className="td">{num(t.qty)}</td><td className="td">{rp(t.nilai)}</td></tr>)}</Table>}</div>
        </div>)}
      </Async>
      <Async q={stock}>{(rows) => <div className="card p-4"><h2 className="mb-2 font-extrabold">Item stok menipis / habis</h2><Table head={['SKU', 'Nama', 'Stok', 'Minimum', 'Status']}>{rows.filter((r) => r.status !== 'AMAN').map((r) => <tr key={r.sku}><td className="td font-mono text-xs">{r.sku}</td><td className="td">{r.name}</td><td className="td">{r.stock}</td><td className="td">{r.min_stock}</td><td className="td">{r.status}</td></tr>)}</Table></div>}</Async>
    </>
  );
}
