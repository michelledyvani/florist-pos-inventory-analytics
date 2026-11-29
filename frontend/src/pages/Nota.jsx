import { useState } from 'react';
import { api, errMsg } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Async, PageHeader, Badge, Modal, Field, Table, Pager, useFetch, useToast, Empty, SubmitButton } from '../ui.jsx';
import { rp, fmtDate } from '../format.js';

export default function Nota() {
  const { isOwner } = useAuth(); const toast = useToast();
  const [page, setPage] = useState(1), [status, setStatus] = useState(''), [channel, setChannel] = useState(''), [open, setOpen] = useState(null);
  const q = useFetch(async () => (await api.get('/sales', { params: { page, status: status || undefined, channel: channel || undefined } })).data, [page, status, channel]);
  return (
    <>
      <PageHeader title="Riwayat Nota 📒" subtitle="Nota tidak bisa dihapus. Kesalahan dibatalkan lewat pembatalan atau refund." />
      <div className="mb-3 flex flex-wrap gap-2">
        <select className="input !w-auto" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Filter status"><option value="">Semua status</option><option>Completed</option><option>Cancelled</option><option>Refunded</option></select>
        <select className="input !w-auto" value={channel} onChange={(e) => { setChannel(e.target.value); setPage(1); }} aria-label="Filter kanal"><option value="">Semua kanal</option><option>POS</option><option>Online</option></select>
      </div>
      <div className="card p-3">
        <Async q={q} empty={<Empty title="Belum ada nota" />}>
          {(d) => (<><Table head={['No. nota', 'Tanggal', 'Kanal', 'Total', 'Status', '']}>{d.data.map((s) => <tr key={s.id}><td className="td font-mono text-xs">{s.invoice_no}</td><td className="td">{fmtDate(s.sale_date)}</td><td className="td">{s.channel}</td><td className="td font-bold">{rp(s.total)}</td><td className="td"><Badge kind={s.status} /></td><td className="td"><button className="btn btn-soft !min-h-9" onClick={() => setOpen(s.id)}>Detail</button></td></tr>)}</Table><Pager page={d.page} total={d.total} size={d.size} onPage={setPage} /></>)}
        </Async>
      </div>
      <Detail id={open} owner={isOwner} onClose={() => setOpen(null)} onChanged={() => { setOpen(null); q.reload(); toast('Status nota diperbarui'); }} />
    </>
  );
}
function Detail({ id, owner, onClose, onChanged }) {
  const q = useFetch(async () => (id ? (await api.get('/sales/' + id)).data.data : null), [id]);
  const [mode, setMode] = useState(null), [reason, setReason] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  if (!id) return null;
  async function submit(e) { e.preventDefault(); setBusy(true); setErr(''); try { await api.post(`/sales/${id}/void`, { type: mode, reason }); setMode(null); setReason(''); onChanged(); } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); } }
  return (
    <Modal open onClose={onClose} title="Detail nota" wide>
      <Async q={q}>{(s) => s && (
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2"><div><div className="font-mono text-base font-extrabold text-rose-brand">{s.invoice_no}</div><div className="text-plum-soft">{fmtDate(s.sale_date)} · {s.channel} · {s.payment_method}</div></div><Badge kind={s.status} /></div>
          <Table head={['Produk', 'Qty', 'Harga', 'Subtotal']}>{s.items.map((i) => <tr key={i.id}><td className="td">{i.name}{i.variant ? ` · ${i.variant}` : ''}</td><td className="td">{i.qty}</td><td className="td">{rp(i.unit_price)}</td><td className="td">{rp(i.qty * i.unit_price)}</td></tr>)}</Table>
          <div className="text-right">{s.discount > 0 && <div className="text-plum-soft">Diskon −{rp(s.discount)}</div>}<div className="text-lg font-extrabold">Total {rp(s.total)}</div></div>
          {s.status_reason && <p className="rounded-2xl bg-amber-50 p-3">Alasan {s.status === 'Cancelled' ? 'pembatalan' : 'refund'}: {s.status_reason}</p>}
          {owner && s.status === 'Completed' && !mode && <div className="flex gap-2"><button className="btn btn-danger" onClick={() => setMode('cancel')}>Batalkan nota</button><button className="btn btn-ghost" onClick={() => setMode('refund')}>Refund</button></div>}
          {mode && (
            <form onSubmit={submit} className="space-y-3 rounded-2xl bg-pink-50 p-4">
              <p className="font-bold">{mode === 'cancel' ? 'Batalkan nota: stok kembali dan kas dibalik.' : 'Refund: uang dikembalikan, stok tidak kembali.'}</p>
              <Field label="Alasan"><input className="input" required minLength={3} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
              {err && <p role="alert" className="text-sm font-bold text-red-700">{err}</p>}
              <div className="flex gap-2"><SubmitButton busy={busy} className="btn btn-primary">Konfirmasi</SubmitButton><button type="button" className="btn btn-ghost" onClick={() => setMode(null)}>Batal</button></div>
            </form>
          )}
        </div>)}
      </Async>
    </Modal>
  );
}
