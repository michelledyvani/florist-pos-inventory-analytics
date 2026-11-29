import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from 'recharts';
import { api } from '../api.js';
import { Async, PageHeader, Stat, Table, Badge, useFetch, ErrorBox } from '../ui.jsx';
import { num } from '../format.js';

const DASH_URL = import.meta.env.VITE_DS_DASHBOARD_URL || 'http://localhost:8501';

export default function Analitik() {
  const pred = useFetch(async () => (await api.get('/analytics/predictions')).data, []);
  const info = useFetch(async () => (await api.get('/analytics/model-info')).data, []);
  const dq = useFetch(async () => (await api.get('/analytics/data-quality')).data, []);
  return (
    <>
      <PageHeader title="Analitik & Prediksi 🔮" subtitle="Hasil tim Data Science: prediksi kebutuhan dan risiko stok menipis minggu depan.">
        <a className="btn btn-soft" href={DASH_URL} target="_blank" rel="noreferrer">Buka dashboard Data Science ↗</a>
      </PageHeader>
      <Async q={pred}>{(p) => (
        <div className="space-y-5">
          <p className="rounded-2xl bg-amber-50 p-3 text-sm"><b>Catatan:</b> data berasal dari <b>{p.meta.sumber}</b>, minggu dasar {p.meta.minggu_dasar}. Prediksi adalah alat bantu, bukan kepastian. {p.meta.catatan}</p>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat label="SKU dipantau" value={p.items.length} /><Stat label="Diprediksi berisiko" value={p.items.filter((i) => i.risiko_menipis).length} tone="lilac" /><Stat label="Ambang risiko" value={p.meta.ambang} /><Stat label="Minggu dasar" value={p.meta.minggu_dasar} /></div>
          <section className="card p-4"><h2 className="mb-2 font-extrabold">Prediksi minggu depan per SKU</h2>
            <Table head={['SKU', 'Stok', 'Minimum', 'Prediksi kebutuhan', 'Peluang menipis', 'Saran beli']}>{p.items.map((i) => <tr key={i.sku}><td className="td font-mono text-xs">{i.sku}</td><td className="td">{num(i.stok_terakhir)} {i.unit}</td><td className="td">{num(i.stok_minimum)}</td><td className="td">{num(i.prediksi_kebutuhan)}</td><td className="td"><Badge kind={i.risiko_menipis ? 'MENIPIS' : 'AMAN'}>{(i.probabilitas_risiko * 100).toFixed(1)}%</Badge></td><td className="td font-bold">{i.saran_beli > 0 ? `${num(i.saran_beli)} ${i.unit}` : '-'}</td></tr>)}</Table>
          </section>
          <section className="card p-4" aria-label="Grafik peluang risiko"><h2 className="mb-2 font-extrabold">Peluang stok ≤ minimum</h2>
            <div style={{ height: 320 }}><ResponsiveContainer><BarChart layout="vertical" data={[...p.items].sort((a, b) => a.probabilitas_risiko - b.probabilitas_risiko)} margin={{ left: 20 }}><CartesianGrid stroke="#f1dce6" horizontal={false} /><XAxis type="number" tickFormatter={(v) => `${Math.round(v * 100)}%`} domain={[0, (max) => Math.max(0.1, Math.ceil(max * 12) / 10 / 1.2)]} /><YAxis type="category" dataKey="sku" width={80} tick={{ fontSize: 11 }} /><Tooltip formatter={(v) => `${(v * 100).toFixed(1)}%`} /><Bar dataKey="probabilitas_risiko" name="Peluang" radius={[0, 6, 6, 0]}>{p.items.map((i) => <Cell key={i.sku} fill={i.risiko_menipis ? '#d6336c' : '#f093b8'} />)}</Bar></BarChart></ResponsiveContainer></div>
          </section>
        </div>)}
      </Async>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <section className="card p-4"><h2 className="mb-2 font-extrabold">Perbandingan model (data uji)</h2>
          <Async q={info}>{(m) => (<><p className="mb-2 text-xs text-plum-soft">Terpilih: peramalan <b>{m.info.peramalan_terpilih.model}</b>, risiko <b>{m.info.risiko_terpilih.model}</b>. Uji: {m.info.split.minggu_uji} minggu terakhir (sejak {m.info.split.mulai_uji}).</p>
            <Table head={['Model risiko', 'Fitur', 'Presisi', 'Recall', 'F1']}>{m.risiko.map((r, i) => <tr key={i}><td className="td">{r.model}</td><td className="td text-xs">{r.fitur}</td><td className="td">{r.precision}</td><td className="td">{r.recall}</td><td className="td font-bold">{r.F1}</td></tr>)}</Table></>)}</Async>
        </section>
        <section className="card p-4"><h2 className="mb-2 font-extrabold">Kualitas data</h2>
          <Async q={dq}>{(d) => (<><p className="mb-2 text-sm">Aturan validasi lulus: <b>{d.laporan.aturan_lulus}/{d.laporan.aturan_total}</b></p><Table head={['Kode', 'Aturan', 'Status']}>{d.validasi.map((v) => <tr key={v.kode}><td className="td">{v.kode}</td><td className="td text-xs">{v.aturan}</td><td className="td"><Badge kind={v.status === 'LULUS' ? 'AMAN' : 'HABIS'}>{v.status}</Badge></td></tr>)}</Table></>)}</Async>
        </section>
      </div>
    </>
  );
}
