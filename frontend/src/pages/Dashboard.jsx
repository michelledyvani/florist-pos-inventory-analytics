import { Link } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Async, PageHeader, Stat, Badge, Empty } from '../ui.jsx';
import { rp, rpShort, num, fmtDate } from '../format.js';

const short = (d) => String(d).slice(5, 10).split('-').reverse().join('/');

export default function Dashboard() {
  const { user, isOwner } = useAuth();
  const q = useFetchDash();
  return (
    <>
      <PageHeader title={`Halo, ${user.name.split(' ')[0]}! 🌸`} subtitle="Ringkasan toko hari ini">
        <Link to="/kasir" className="btn btn-primary">🛍️ Buka kasir</Link>
      </PageHeader>
      <Async q={q}>
        {(d) => (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Omzet hari ini" value={rp(d.hari_ini.omzet)} hint={`${num(d.hari_ini.nota)} nota`} />
              {isOwner && <Stat label="Pemasukan bulan ini" value={rpShort(d.keuangan_bulan_ini.income)} tone="lilac" />}
              {isOwner && <Stat label="Laba/rugi kas bulan ini" value={rpShort(d.keuangan_bulan_ini.profit)} tone={d.keuangan_bulan_ini.profit < 0 ? 'pink' : 'green'} />}
              {isOwner && <Stat label="Saldo kas" value={rpShort(d.saldo_kas)} hint="modal + laba/rugi" />}
              {!isOwner && <Stat label="Stok habis" value={num(d.stok.habis)} />}
              {!isOwner && <Stat label="Stok menipis" value={num(d.stok.menipis)} />}
            </div>
            <div className="grid gap-5 lg:grid-cols-3">
              <section className="card p-5 lg:col-span-2" aria-label="Omzet 30 hari">
                <h2 className="mb-3 font-extrabold">Omzet harian (30 hari terakhir)</h2>
                {d.harian_30_hari.length === 0 ? <Empty title="Belum ada penjualan 30 hari terakhir" hint="Catat penjualan lewat menu Kasir" /> : (
                  <div style={{ height: 240 }}>
                    <ResponsiveContainer><BarChart data={d.harian_30_hari.map((x) => ({ ...x, t: short(x.tanggal) }))}>
                      <CartesianGrid stroke="#f1dce6" vertical={false} /><XAxis dataKey="t" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `${v / 1000}rb`} />
                      <Tooltip formatter={(v) => rp(v)} labelFormatter={(l) => `Tanggal ${l}`} /><Bar dataKey="omzet" name="Omzet" fill="#d6336c" radius={[6, 6, 0, 0]} />
                    </BarChart></ResponsiveContainer>
                  </div>
                )}
              </section>
              <section className="card p-5" aria-label="Stok perlu perhatian">
                <div className="mb-3 flex items-center justify-between"><h2 className="font-extrabold">Stok perlu perhatian</h2><Link to="/stok" className="text-xs font-bold text-rose-brand">Lihat semua</Link></div>
                {d.stok_perhatian.length === 0 ? <Empty icon="✅" title="Semua stok aman" /> : (
                  <ul className="space-y-2">{d.stok_perhatian.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-2 rounded-2xl bg-pink-50 px-3 py-2 text-sm"><span className="min-w-0 truncate font-bold">{s.name}{s.variant ? ` · ${s.variant}` : ''}</span><span className="flex shrink-0 items-center gap-2"><span className="text-xs text-plum-soft">{s.stock}/{s.min_stock}</span><Badge kind={s.status} /></span></li>
                  ))}</ul>
                )}
              </section>
            </div>
            <section className="card p-5" aria-label="Produk terlaris">
              <h2 className="mb-3 font-extrabold">Terlaris 30 hari terakhir</h2>
              {d.terlaris_30_hari.length === 0 ? <Empty title="Belum ada data" /> : <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">{d.terlaris_30_hari.map((t, i) => <li key={t.produk} className="rounded-2xl bg-lilac-100 px-3 py-2 text-sm"><span className="font-extrabold text-lilac-500">#{i + 1}</span> {t.produk}<div className="text-xs text-plum-soft">{num(t.qty)} terjual</div></li>)}</ol>}
            </section>
            <p className="text-xs text-plum-soft">Data per {fmtDate(d.tanggal)}. Laba/rugi kas = pemasukan − pengeluaran (belum termasuk HPP).</p>
          </div>
        )}
      </Async>
    </>
  );
}
import { useFetch } from '../ui.jsx';
function useFetchDash() { return useFetch(async () => (await api.get('/dashboard')).data.data, []); }
