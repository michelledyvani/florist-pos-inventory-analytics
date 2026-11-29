import { useRef, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid } from 'recharts';
import { api, errMsg, errCode, newKey, withKey } from '../api.js';
import { Async, PageHeader, Stat, Modal, Field, Table, Pager, useFetch, useToast, Empty, SubmitButton } from '../ui.jsx';
import { rp, rpShort, fmtDate, todayStr, monthStart } from '../format.js';

export default function Kas() {
  const toast = useToast();
  const [from, setFrom] = useState(monthStart()), [to, setTo] = useState(todayStr()), [type, setType] = useState(''), [page, setPage] = useState(1), [form, setForm] = useState(null);
  const sum = useFetch(async () => (await api.get('/finance/summary', { params: { from, to } })).data.data, [from, to]);
  const ent = useFetch(async () => (await api.get('/finance/entries', { params: { from, to, type: type || undefined, page } })).data, [from, to, type, page]);
  const reload = () => { sum.reload(); ent.reload(); };
  return (
    <>
      <PageHeader title="Buku Kas 💰" subtitle="Kas masuk dan keluar. Modal awal bukan pemasukan. Bukan HPP/akuntansi penuh.">
        <button className="btn btn-primary" onClick={() => setForm('Expense')}>− Catat pengeluaran</button><button className="btn btn-soft" onClick={() => setForm('Income')}>＋ Pemasukan lain</button>
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-end gap-3"><Field label="Dari"><input type="date" className="input" value={from} max={to} onChange={(e) => { setFrom(e.target.value); setPage(1); }} /></Field><Field label="Sampai"><input type="date" className="input" value={to} min={from} max={todayStr()} onChange={(e) => { setTo(e.target.value); setPage(1); }} /></Field></div>
      <Async q={sum}>{(s) => (
        <div className="mb-5 space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Stat label="Pemasukan" value={rpShort(s.income)} tone="lilac" /><Stat label="Pengeluaran" value={rpShort(s.expense)} /><Stat label="Laba/rugi kas" value={rpShort(s.profit)} tone={s.profit < 0 ? 'pink' : 'green'} /><Stat label="Saldo kas (sampai tanggal akhir)" value={rpShort(s.balance)} /></div>
          {s.monthly.length > 0 && <div className="card p-4" style={{ height: 260 }} aria-label="Grafik kas bulanan"><ResponsiveContainer><BarChart data={s.monthly}><CartesianGrid stroke="#f1dce6" vertical={false} /><XAxis dataKey="month" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `${v / 1e6}jt`} /><Tooltip formatter={(v) => rp(v)} /><Legend /><Bar dataKey="income" name="Pemasukan" fill="#d6336c" radius={[6, 6, 0, 0]} /><Bar dataKey="expense" name="Pengeluaran" fill="#7c5cd6" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer></div>}
        </div>)}
      </Async>
      <div className="card p-3">
        <div className="mb-2 flex gap-2">{[['', 'Semua'], ['Income', 'Masuk'], ['Expense', 'Keluar']].map(([k, l]) => <button key={k} className={`btn !min-h-9 ${type === k ? 'btn-primary' : 'btn-ghost'}`} aria-pressed={type === k} onClick={() => { setType(k); setPage(1); }}>{l}</button>)}</div>
        <Async q={ent} empty={<Empty title="Tidak ada catatan pada rentang ini" />}>
          {(d) => (<><Table head={['Tanggal', 'Kategori', 'Metode', 'Nominal', 'Rujukan']}>{d.data.map((e) => <tr key={e.id}><td className="td">{fmtDate(e.entry_date)}</td><td className="td font-bold">{e.category}</td><td className="td">{e.payment_method}</td><td className={`td font-bold ${e.entry_type === 'Expense' ? 'text-red-600' : 'text-emerald-700'}`}>{e.entry_type === 'Expense' ? '−' : '+'}{rp(e.amount)}</td><td className="td font-mono text-xs">{e.reference || '-'}</td></tr>)}</Table><Pager page={d.page} total={d.total} size={d.size} onPage={setPage} /></>)}
        </Async>
      </div>
      <EntryModal type={form} onClose={() => setForm(null)} onDone={() => { setForm(null); reload(); toast('Catatan kas tersimpan'); }} />
    </>
  );
}
function EntryModal({ type, onClose, onDone }) {
  const cats = useFetch(async () => (await api.get('/finance/categories')).data, []);
  const [f, setF] = useState({ category: '', amount: '', payment_method: 'Tunai', description: '', date: todayStr() }), [busy, setBusy] = useState(false), [err, setErr] = useState(''); const key = useRef(newKey());
  if (!type) return null;
  async function save(e) {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api.post(type === 'Expense' ? '/finance/expenses' : '/finance/incomes', { ...f, amount: Number(f.amount) }, withKey(key.current)); key.current = newKey(); onDone(); } catch (x) { if (errCode(x) === 'DUPLICATE_SUBMISSION') onDone(); else setErr(errMsg(x)); } finally { setBusy(false); }
  }
  const list = (type === 'Expense' ? cats.data?.expense : cats.data?.income) || [];
  return (
    <Modal open onClose={onClose} title={type === 'Expense' ? 'Catat pengeluaran' : 'Catat pemasukan lain'}>
      <form onSubmit={save} className="space-y-3">
        <Field label="Kategori"><select className="input" required value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}><option value="">Pilih…</option>{list.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Nominal (Rp)"><input className="input" required inputMode="numeric" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value.replace(/\D/g, '') })} /></Field><Field label="Tanggal"><input type="date" className="input" max={todayStr()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} required /></Field></div>
        <Field label="Metode"><select className="input" value={f.payment_method} onChange={(e) => setF({ ...f, payment_method: e.target.value })}>{['Tunai', 'QRIS', 'Transfer Bank', 'E-Wallet'].map((p) => <option key={p}>{p}</option>)}</select></Field>
        <Field label="Keterangan"><input className="input" maxLength={200} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        {err && <p role="alert" className="rounded-2xl bg-red-50 p-3 text-sm font-bold text-red-700">{err}</p>}
        <SubmitButton busy={busy} className="btn btn-primary w-full">Simpan</SubmitButton>
      </form>
    </Modal>
  );
}
