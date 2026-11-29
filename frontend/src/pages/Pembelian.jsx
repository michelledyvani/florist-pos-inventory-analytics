import { useRef, useState } from 'react';
import { api, errMsg, errCode, newKey, withKey } from '../api.js';
import { Async, PageHeader, Field, Table, useFetch, useToast, Empty, SubmitButton } from '../ui.jsx';
import { rp, fmtDate, todayStr } from '../format.js';

export default function Pembelian() {
  const toast = useToast();
  const items = useFetch(async () => (await api.get('/items', { params: { tracked: 'true' } })).data.data, []);
  const list = useFetch(async () => (await api.get('/purchases')).data.data, []);
  const [lines, setLines] = useState([{ item_id: '', qty: '', unit_cost: '' }]), [supplier, setSupplier] = useState(''), [pay, setPay] = useState('Tunai'), [date, setDate] = useState(todayStr());
  const [busy, setBusy] = useState(false), [err, setErr] = useState(''); const key = useRef(newKey());
  const total = lines.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.unit_cost) || 0), 0);
  const upd = (i, p) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...p } : l)));
  async function save(e) {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      await api.post('/purchases', { date, supplier: supplier || undefined, payment_method: pay, items: lines.map((l) => ({ item_id: Number(l.item_id), qty: Number(l.qty), unit_cost: Number(l.unit_cost) })) }, withKey(key.current));
      done();
    } catch (x) { if (errCode(x) === 'DUPLICATE_SUBMISSION') done(); else setErr(errMsg(x)); } finally { setBusy(false); }
  }
  function done() { toast('Pembelian tersimpan, stok bertambah'); setLines([{ item_id: '', qty: '', unit_cost: '' }]); setSupplier(''); key.current = newKey(); list.reload(); items.reload(); }
  return (
    <>
      <PageHeader title="Pembelian 🧾" subtitle="Catat belanja bahan/barang. Stok bertambah dan kas berkurang otomatis." />
      <div className="grid gap-5 lg:grid-cols-5">
        <form onSubmit={save} className="card space-y-3 p-5 lg:col-span-3" aria-label="Form pembelian">
          <div className="grid grid-cols-2 gap-3"><Field label="Tanggal"><input type="date" className="input" max={todayStr()} value={date} onChange={(e) => setDate(e.target.value)} required /></Field><Field label="Metode bayar"><select className="input" value={pay} onChange={(e) => setPay(e.target.value)}>{['Tunai', 'QRIS', 'Transfer Bank', 'E-Wallet'].map((p) => <option key={p}>{p}</option>)}</select></Field></div>
          <Field label="Pemasok (opsional)"><input className="input" value={supplier} maxLength={100} onChange={(e) => setSupplier(e.target.value)} placeholder="mis. Toko Bunga Rawabelong" /></Field>
          <div className="space-y-2">{lines.map((l, i) => (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_4rem_6rem_2.5rem] items-end gap-2">
              <Field label={i === 0 ? 'Item' : ''}><select className="input" required value={l.item_id} onChange={(e) => { const it = (items.data || []).find((x) => x.id === Number(e.target.value)); upd(i, { item_id: e.target.value, unit_cost: l.unit_cost || it?.buy_price || '' }); }} aria-label={`Item baris ${i + 1}`}><option value="">Pilih…</option>{(items.data || []).map((it) => <option key={it.id} value={it.id}>{it.name}{it.variant ? ` · ${it.variant}` : ''} ({it.unit})</option>)}</select></Field>
              <Field label={i === 0 ? 'Jumlah' : ''}><input className="input" required inputMode="numeric" value={l.qty} onChange={(e) => upd(i, { qty: e.target.value.replace(/\D/g, '') })} aria-label={`Jumlah baris ${i + 1}`} /></Field>
              <Field label={i === 0 ? 'Harga satuan' : ''}><input className="input" required inputMode="numeric" value={l.unit_cost} onChange={(e) => upd(i, { unit_cost: e.target.value.replace(/\D/g, '') })} aria-label={`Harga baris ${i + 1}`} /></Field>
              <button type="button" className="btn btn-ghost !min-h-11 !px-0" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, j) => j !== i))} aria-label={`Hapus baris ${i + 1}`}>✕</button>
            </div>))}
          </div>
          <button type="button" className="btn btn-soft" onClick={() => setLines([...lines, { item_id: '', qty: '', unit_cost: '' }])}>＋ Tambah baris</button>
          <div className="flex items-center justify-between rounded-2xl bg-lilac-100 p-3 font-extrabold"><span>Total belanja</span><span className="text-rose-brand">{rp(total)}</span></div>
          {err && <p role="alert" className="rounded-2xl bg-red-50 p-3 text-sm font-bold text-red-700">{err}</p>}
          <SubmitButton busy={busy} className="btn btn-primary w-full">Simpan pembelian</SubmitButton>
        </form>
        <section className="card p-4 lg:col-span-2" aria-label="Riwayat pembelian">
          <h2 className="mb-2 font-extrabold">Pembelian terakhir</h2>
          <Async q={list} empty={<Empty title="Belum ada pembelian" />}>{(rows) => <Table head={['No. PO', 'Tanggal', 'Total']}>{rows.slice(0, 10).map((p) => <tr key={p.id}><td className="td font-mono text-xs">{p.po_no}</td><td className="td">{fmtDate(p.purchase_date)}</td><td className="td font-bold">{rp(p.total)}</td></tr>)}</Table>}</Async>
        </section>
      </div>
    </>
  );
}
