import { useState } from 'react';
import { api, errMsg } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Async, PageHeader, Modal, Field, Table, Badge, useFetch, useToast, Empty, SubmitButton } from '../ui.jsx';
import { rp } from '../format.js';

const KIND = { product: 'Produk', material: 'Bahan', service: 'Jasa' };
export default function Produk() {
  const { isOwner } = useAuth(); const toast = useToast();
  const [q, setQ] = useState(''), [kind, setKind] = useState(''), [edit, setEdit] = useState(null), [add, setAdd] = useState(false);
  const list = useFetch(async () => (await api.get('/items', { params: { q: q || undefined, kind: kind || undefined } })).data.data, [q, kind]);
  return (
    <>
      <PageHeader title="Produk 🌸" subtitle="Daftar produk, bahan, dan jasa beserta harga.">
        <button className="btn btn-primary" onClick={() => setAdd(true)}>＋ Produk baru</button>
      </PageHeader>
      <div className="mb-3 flex flex-wrap gap-2"><input className="input !w-60" placeholder="🔍 Cari…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari produk" />
        <select className="input !w-auto" value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Filter jenis"><option value="">Semua jenis</option>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      <div className="card p-3"><Async q={list} empty={<Empty title="Produk tidak ditemukan" />}>{(rows) => (
        <Table head={['SKU', 'Nama', 'Jenis', 'Harga POS', 'Harga online', 'Harga beli', 'Stok', '']}>{rows.map((i) => <tr key={i.id}><td className="td font-mono text-xs">{i.sku}</td><td className="td font-bold">{i.name}{i.variant ? <span className="font-normal text-plum-soft"> · {i.variant}</span> : ''}</td><td className="td">{KIND[i.kind]}</td><td className="td">{i.sell_price_pos ? rp(i.sell_price_pos) : '-'}</td><td className="td">{i.sell_price_online ? rp(i.sell_price_online) : '-'}</td><td className="td">{rp(i.buy_price)}</td><td className="td">{i.track_inventory ? <Badge kind={i.status}>{i.stock}</Badge> : '-'}</td><td className="td"><button className="btn btn-soft !min-h-9" onClick={() => setEdit(i)}>Ubah</button></td></tr>)}</Table>)}</Async></div>
      <EditModal item={edit} owner={isOwner} onClose={() => setEdit(null)} onDone={() => { setEdit(null); list.reload(); toast('Produk diperbarui'); }} />
      <AddModal open={add} onClose={() => setAdd(false)} onDone={() => { setAdd(false); list.reload(); toast('Produk ditambahkan'); }} />
    </>
  );
}
function EditModal({ item, owner, onClose, onDone }) {
  const [f, setF] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  if (!item) return null;
  const v = f || { sell_price_pos: item.sell_price_pos, sell_price_online: item.sell_price_online, buy_price: item.buy_price, min_stock: item.min_stock };
  const set = (k, x) => setF({ ...v, [k]: Number(String(x).replace(/\D/g, '')) });
  async function save(e) { e.preventDefault(); setBusy(true); setErr(''); try { const body = owner ? v : { min_stock: v.min_stock }; await api.patch('/items/' + item.id, body); onDone(); } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); } }
  return (
    <Modal open onClose={onClose} title={`Ubah · ${item.name}`}>
      <form onSubmit={save} className="space-y-3">
        {!owner && <p className="rounded-2xl bg-amber-50 p-3 text-sm">Harga hanya bisa diubah Owner. Anda bisa mengubah stok minimum.</p>}
        <div className="grid grid-cols-2 gap-3"><Field label="Harga POS"><input className="input" disabled={!owner} inputMode="numeric" value={v.sell_price_pos} onChange={(e) => set('sell_price_pos', e.target.value)} /></Field><Field label="Harga online"><input className="input" disabled={!owner} inputMode="numeric" value={v.sell_price_online} onChange={(e) => set('sell_price_online', e.target.value)} /></Field></div>
        <div className="grid grid-cols-2 gap-3"><Field label="Harga beli"><input className="input" disabled={!owner} inputMode="numeric" value={v.buy_price} onChange={(e) => set('buy_price', e.target.value)} /></Field><Field label="Stok minimum"><input className="input" inputMode="numeric" value={v.min_stock} onChange={(e) => set('min_stock', e.target.value)} /></Field></div>
        {err && <p role="alert" className="rounded-2xl bg-red-50 p-3 text-sm font-bold text-red-700">{err}</p>}
        <SubmitButton busy={busy} className="btn btn-primary w-full">Simpan</SubmitButton>
      </form>
    </Modal>
  );
}
function AddModal({ open, onClose, onDone }) {
  const blank = { sku: '', name: '', variant: '', group_name: '', kind: 'product', unit: 'pcs', sell_price_pos: '', sell_price_online: '', buy_price: '', track_inventory: false, min_stock: '', opening_stock: '' };
  const [f, setF] = useState(blank), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  if (!open) return null;
  const n = (k) => Number(f[k]) || 0;
  async function save(e) {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api.post('/items', { ...f, sell_price_pos: n('sell_price_pos'), sell_price_online: n('sell_price_online'), buy_price: n('buy_price'), min_stock: n('min_stock'), opening_stock: n('opening_stock'), track_inventory: f.kind === 'service' ? false : f.track_inventory }); setF(blank); onDone(); } catch (x) { setErr(errMsg(x) + (x.response?.data?.error?.details?.[0] ? `: ${x.response.data.error.details[0].field} ${x.response.data.error.details[0].message}` : '')); } finally { setBusy(false); }
  }
  const t = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <Modal open onClose={onClose} title="Produk baru" wide>
      <form onSubmit={save} className="grid gap-3 md:grid-cols-2">
        <Field label="SKU"><input className="input" required value={f.sku} onChange={t('sku')} placeholder="BKT-MWR-01" /></Field><Field label="Nama"><input className="input" required value={f.name} onChange={t('name')} /></Field>
        <Field label="Varian"><input className="input" value={f.variant} onChange={t('variant')} /></Field><Field label="Kelompok"><input className="input" required value={f.group_name} onChange={t('group_name')} placeholder="Buket / Bloombox / Bahan Pendukung…" /></Field>
        <Field label="Jenis"><select className="input" value={f.kind} onChange={t('kind')}><option value="product">Produk</option><option value="material">Bahan</option><option value="service">Jasa</option></select></Field><Field label="Satuan"><input className="input" value={f.unit} onChange={t('unit')} /></Field>
        <Field label="Harga POS"><input className="input" inputMode="numeric" value={f.sell_price_pos} onChange={t('sell_price_pos')} /></Field><Field label="Harga online"><input className="input" inputMode="numeric" value={f.sell_price_online} onChange={t('sell_price_online')} /></Field>
        <Field label="Harga beli"><input className="input" inputMode="numeric" value={f.buy_price} onChange={t('buy_price')} /></Field>
        {f.kind !== 'service' && <label className="flex items-center gap-2 pt-6 text-sm font-bold"><input type="checkbox" className="h-5 w-5 accent-rose-600" checked={f.track_inventory} onChange={(e) => setF({ ...f, track_inventory: e.target.checked })} />Lacak stok</label>}
        {f.track_inventory && <><Field label="Stok awal"><input className="input" inputMode="numeric" value={f.opening_stock} onChange={t('opening_stock')} /></Field><Field label="Stok minimum"><input className="input" inputMode="numeric" value={f.min_stock} onChange={t('min_stock')} /></Field></>}
        {err && <p role="alert" className="rounded-2xl bg-red-50 p-3 text-sm font-bold text-red-700 md:col-span-2">{err}</p>}
        <div className="md:col-span-2"><SubmitButton busy={busy} className="btn btn-primary w-full">Simpan produk</SubmitButton></div>
      </form>
    </Modal>
  );
}
