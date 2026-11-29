import { useState } from 'react';
import { api, errMsg, newKey, withKey } from '../api.js';
import { Async, PageHeader, Badge, Modal, Field, Table, Pager, useFetch, useToast, Empty, SubmitButton } from '../ui.jsx';
import { num, fmtDate } from '../format.js';

export default function Stok() {
  const toast = useToast();
  const [status, setStatus] = useState(''), [q, setQ] = useState(''), [adj, setAdj] = useState(null), [hist, setHist] = useState(null);
  const list = useFetch(async () => (await api.get('/items', { params: { tracked: 'true', status: status || undefined, q: q || undefined } })).data.data, [status, q]);
  const counts = useFetch(async () => (await api.get('/items', { params: { tracked: 'true' } })).data.data, []);
  const c = (counts.data || []).reduce((a, i) => ({ ...a, [i.status]: (a[i.status] || 0) + 1 }), {});
  return (
    <>
      <PageHeader title="Stok 📦" subtitle="Pantau bahan dan barang dagang. Status dihitung dari stok minimum." />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {[['', 'Semua', counts.data?.length], ['HABIS', 'Habis', c.HABIS], ['MENIPIS', 'Menipis', c.MENIPIS], ['AMAN', 'Aman', c.AMAN]].map(([k, l, n]) => <button key={k} aria-pressed={status === k} onClick={() => setStatus(k)} className={`btn !min-h-9 ${status === k ? 'btn-primary' : 'btn-ghost'}`}>{l} {n !== undefined && <span className="opacity-80">({n || 0})</span>}</button>)}
        <input className="input !w-56" placeholder="🔍 Cari…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari stok" />
      </div>
      <div className="card p-3">
        <Async q={list} empty={<Empty title="Tidak ada item" hint="Ubah filter atau kata kunci" />}>
          {(rows) => (
            <Table head={['SKU', 'Nama', 'Stok', 'Minimum', 'Status', '']}>
              {rows.map((i) => (
                <tr key={i.id}><td className="td font-mono text-xs">{i.sku}</td><td className="td font-bold">{i.name}{i.variant ? <span className="font-normal text-plum-soft"> · {i.variant}</span> : ''}</td>
                  <td className="td">{num(i.stock)} {i.unit}</td><td className="td">{num(i.min_stock)}</td><td className="td"><Badge kind={i.status} /></td>
                  <td className="td whitespace-nowrap"><button className="btn btn-soft !min-h-9" onClick={() => setAdj(i)}>Sesuaikan</button> <button className="btn btn-ghost !min-h-9" onClick={() => setHist(i)}>Riwayat</button></td></tr>
              ))}
            </Table>
          )}
        </Async>
      </div>
      <AdjustModal item={adj} onClose={() => setAdj(null)} onDone={() => { setAdj(null); list.reload(); counts.reload(); toast('Stok diperbarui'); }} />
      <HistoryModal item={hist} onClose={() => setHist(null)} />
    </>
  );
}

function AdjustModal({ item, onClose, onDone }) {
  const [kind, setKind] = useState('opname'), [qty, setQty] = useState(''), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const key = useState(() => newKey())[0];
  if (!item) return null;
  async function save(e) {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api.post('/stock/adjustments', { item_id: item.id, kind, qty: Number(qty), note }, withKey(key + kind + qty)); onDone(); } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  }
  return (
    <Modal open onClose={onClose} title={`Sesuaikan stok · ${item.name}`}>
      <form onSubmit={save} className="space-y-3">
        <p className="rounded-2xl bg-pink-50 p-3 text-sm">Stok sistem sekarang: <b>{num(item.stock)} {item.unit}</b></p>
        <Field label="Jenis penyesuaian"><select className="input" value={kind} onChange={(e) => setKind(e.target.value)}><option value="opname">Stok opname (isi hasil hitung fisik)</option><option value="susut">Susut / rusak (kurangi)</option><option value="pemakaian">Pemakaian produksi (kurangi)</option></select></Field>
        <Field label={kind === 'opname' ? `Stok fisik (${item.unit})` : `Jumlah dikurangi (${item.unit})`}><input className="input" required inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))} /></Field>
        <Field label="Alasan"><input className="input" required minLength={3} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="mis. layu, hitung fisik akhir bulan" /></Field>
        {err && <p role="alert" className="rounded-2xl bg-red-50 p-3 text-sm font-bold text-red-700">{err}</p>}
        <SubmitButton busy={busy} className="btn btn-primary w-full">Simpan penyesuaian</SubmitButton>
      </form>
    </Modal>
  );
}
function HistoryModal({ item, onClose }) {
  const [page, setPage] = useState(1);
  const q = useFetch(async () => (item ? (await api.get('/stock/movements', { params: { item_id: item.id, page, size: 8 } })).data : null), [item?.id, page]);
  if (!item) return null;
  return (
    <Modal open onClose={onClose} title={`Riwayat stok · ${item.name}`} wide>
      <Async q={q} empty={<Empty title="Belum ada riwayat" />}>
        {(d) => d && (<><Table head={['Tanggal', 'Sumber', 'Jumlah', 'Sebelum', 'Sesudah', 'Rujukan']}>{d.data.map((m) => <tr key={m.id}><td className="td">{fmtDate(m.move_date)}</td><td className="td">{m.source}</td><td className={`td font-bold ${m.qty < 0 ? 'text-red-600' : 'text-emerald-700'}`}>{m.qty > 0 ? '+' : ''}{m.qty}</td><td className="td">{m.stock_before}</td><td className="td">{m.stock_after}</td><td className="td font-mono text-xs">{m.reference || '-'}</td></tr>)}</Table><Pager page={d.page} total={d.total} size={d.size} onPage={setPage} /></>)}
      </Async>
    </Modal>
  );
}
