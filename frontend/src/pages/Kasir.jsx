import { useMemo, useRef, useState } from 'react';
import { api, errMsg, errCode, newKey, withKey } from '../api.js';
import { Async, PageHeader, Modal, Field, useFetch, useToast, Empty, Badge } from '../ui.jsx';
import { rp, num } from '../format.js';

const PAY = ['Tunai', 'QRIS', 'Transfer Bank', 'E-Wallet'];

export default function Kasir() {
  const toast = useToast();
  const items = useFetch(async () => (await api.get('/items')).data.data.filter((i) => i.kind !== 'material'), []);
  const [q, setQ] = useState(''), [group, setGroup] = useState('Semua');
  const [cart, setCart] = useState([]); // {item, qty}
  const [channel, setChannel] = useState('POS'), [pay, setPay] = useState('Tunai'), [discount, setDiscount] = useState(''), [note, setNote] = useState('');
  const [busy, setBusy] = useState(false), [receipt, setReceipt] = useState(null), [cartOpen, setCartOpen] = useState(false), [problem, setProblem] = useState(null);
  const key = useRef(newKey()); // satu kunci per percobaan bayar; diganti hanya setelah sukses

  const price = (it) => (channel === 'POS' ? it.sell_price_pos : it.sell_price_online);
  const gross = cart.reduce((s, l) => s + price(l.item) * l.qty, 0);
  const disc = Math.min(Number(discount) || 0, gross), total = gross - disc, count = cart.reduce((s, l) => s + l.qty, 0);
  const groups = useMemo(() => ['Semua', ...new Set((items.data || []).map((i) => i.group_name))], [items.data]);
  const shown = (items.data || []).filter((i) => (group === 'Semua' || i.group_name === group) && `${i.name} ${i.variant} ${i.sku}`.toLowerCase().includes(q.toLowerCase()));

  const add = (item) => { setProblem(null); setCart((c) => (c.some((l) => l.item.id === item.id) ? c.map((l) => (l.item.id === item.id ? { ...l, qty: l.qty + 1 } : l)) : [...c, { item, qty: 1 }])); };
  const setQty = (id, qty) => setCart((c) => c.flatMap((l) => (l.item.id !== id ? [l] : qty <= 0 ? [] : [{ ...l, qty: Math.min(qty, 999) }])));

  async function checkout() {
    if (!cart.length) return;
    setBusy(true); setProblem(null);
    const body = { channel, payment_method: pay, discount: disc, note: note || undefined, items: cart.map((l) => ({ item_id: l.item.id, qty: l.qty })) };
    let invoice;
    try { invoice = (await api.post('/sales', body, withKey(key.current))).data.data; }
    catch (e) {
      // Kirim ulang karena jaringan putus lalu server bilang "sudah ada" = sebenarnya sudah sukses.
      if (errCode(e) === 'DUPLICATE_SUBMISSION' && e.response.data.error.details?.previous) invoice = e.response.data.error.details.previous;
      else { setProblem({ msg: errMsg(e), list: e.response?.data?.error?.details }); setBusy(false); return; }
    }
    setReceipt({ ...invoice, lines: cart.map((l) => ({ name: l.item.name + (l.item.variant ? ` · ${l.item.variant}` : ''), qty: l.qty, price: price(l.item) })), pay, channel, gross, disc });
    setCart([]); setDiscount(''); setNote(''); setCartOpen(false); key.current = newKey(); setBusy(false); items.reload(); toast(`Nota ${invoice.invoice_no} tersimpan`);
  }

  const Cart = (
    <div className="flex h-full flex-col gap-3" aria-label="Keranjang">
      <div className="flex gap-2" role="group" aria-label="Kanal">{['POS', 'Online'].map((c) => <button key={c} onClick={() => setChannel(c)} aria-pressed={channel === c} className={`btn flex-1 ${channel === c ? 'btn-primary' : 'btn-ghost'}`}>{c === 'POS' ? '🏪 Toko (POS)' : '📱 Online'}</button>)}</div>
      {cart.length === 0 ? <Empty icon="🛒" title="Keranjang kosong" hint="Ketuk produk untuk menambahkan" /> : (
        <ul className="max-h-[38vh] space-y-2 overflow-y-auto pr-1">
          {cart.map((l) => (
            <li key={l.item.id} className="rounded-2xl bg-pink-50 p-3">
              <div className="flex justify-between gap-2 text-sm font-bold"><span>{l.item.name}{l.item.variant ? ` · ${l.item.variant}` : ''}</span><span>{rp(price(l.item) * l.qty)}</span></div>
              <div className="mt-2 flex items-center gap-2">
                <button className="btn btn-ghost !min-h-9 !px-3" onClick={() => setQty(l.item.id, l.qty - 1)} aria-label={`Kurangi ${l.item.name}`}>−</button>
                <input className="input !min-h-9 w-16 text-center" inputMode="numeric" aria-label={`Jumlah ${l.item.name}`} value={l.qty} onChange={(e) => setQty(l.item.id, Number(e.target.value.replace(/\D/g, '')) || 0)} />
                <button className="btn btn-ghost !min-h-9 !px-3" onClick={() => setQty(l.item.id, l.qty + 1)} aria-label={`Tambah ${l.item.name}`}>＋</button>
                <span className="text-xs text-plum-soft">@ {rp(price(l.item))}</span>
                <button className="ml-auto text-xs font-bold text-red-600" onClick={() => setQty(l.item.id, 0)}>Hapus</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Metode bayar"><select className="input" value={pay} onChange={(e) => setPay(e.target.value)}>{PAY.map((p) => <option key={p}>{p}</option>)}</select></Field>
        <Field label="Diskon (Rp)"><input className="input" inputMode="numeric" value={discount} onChange={(e) => setDiscount(e.target.value.replace(/\D/g, ''))} placeholder="0" /></Field>
      </div>
      <Field label="Catatan (opsional)"><input className="input" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="mis. kartu ucapan: Selamat Wisuda" /></Field>
      <div className="rounded-2xl bg-lilac-100 p-3 text-sm"><div className="flex justify-between"><span>Subtotal</span><span>{rp(gross)}</span></div>{disc > 0 && <div className="flex justify-between text-plum-soft"><span>Diskon</span><span>−{rp(disc)}</span></div>}<div className="mt-1 flex justify-between text-lg font-extrabold text-rose-brand"><span>Total</span><span>{rp(total)}</span></div></div>
      {problem && <div role="alert" className="rounded-2xl bg-red-50 p-3 text-sm font-bold text-red-700">{problem.msg}{problem.list?.map?.((s) => <div key={s.sku} className="text-xs font-normal">{s.name}: stok {s.stock}, dibutuhkan {s.needed}</div>)}</div>}
      <button className="btn btn-primary w-full !py-3 text-base" disabled={busy || !cart.length} onClick={checkout}>{busy ? 'Memproses…' : `Bayar ${rp(total)}`}</button>
    </div>
  );

  return (
    <>
      <PageHeader title="Kasir 🛍️" subtitle="Ketuk produk, atur jumlah, lalu bayar. Stok bahan terpotong otomatis." />
      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        <div className="min-w-0">
          <input className="input mb-3" placeholder="🔍 Cari produk atau SKU…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari produk" />
          <div className="mb-3 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Kelompok produk">{groups.map((g) => <button key={g} role="tab" aria-selected={group === g} onClick={() => setGroup(g)} className={`btn !min-h-9 shrink-0 ${group === g ? 'btn-primary' : 'btn-ghost'}`}>{g}</button>)}</div>
          <Async q={items} empty={<Empty title="Belum ada produk" />}>
            {() => shown.length === 0 ? <Empty icon="🔍" title="Produk tidak ditemukan" hint="Coba kata kunci lain" /> : (
              <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
                {shown.map((i) => {
                  const out = i.track_inventory && i.stock <= 0;
                  return (
                    <li key={i.id}><button disabled={out} onClick={() => add(i)} className="card h-full w-full p-3 text-left transition hover:-translate-y-0.5 hover:border-rose-brand disabled:opacity-50">
                      <div className="text-[11px] font-bold uppercase text-lilac-500">{i.group_name}</div>
                      <div className="text-sm font-extrabold leading-tight">{i.name}</div>
                      {i.variant && <div className="text-xs text-plum-soft">{i.variant}</div>}
                      <div className="mt-2 font-extrabold text-rose-brand">{rp(price(i))}</div>
                      {i.track_inventory && <div className="mt-1 flex items-center gap-1 text-xs"><Badge kind={i.status}>{num(i.stock)} {i.unit}</Badge></div>}
                    </button></li>
                  );
                })}
              </ul>
            )}
          </Async>
        </div>
        <aside className="card sticky top-4 hidden h-fit p-4 lg:block">{Cart}</aside>
      </div>
      <button className="fixed inset-x-4 bottom-20 z-30 flex items-center justify-between rounded-full bg-rose-brand px-5 py-3 font-extrabold text-white shadow-xl lg:hidden" onClick={() => setCartOpen(true)} aria-label="Buka keranjang">
        <span>🛒 {count} item</span><span>{rp(total)}</span>
      </button>
      <Modal open={cartOpen} onClose={() => setCartOpen(false)} title="Keranjang">{Cart}</Modal>
      <Modal open={!!receipt} onClose={() => setReceipt(null)} title="Pembayaran berhasil 🎉">
        {receipt && (
          <div className="space-y-3 text-sm" data-testid="receipt">
            <div className="rounded-2xl bg-pink-50 p-3 text-center"><div className="text-xs text-plum-soft">Nomor nota</div><div className="text-lg font-extrabold text-rose-brand">{receipt.invoice_no}</div></div>
            <ul className="space-y-1">{receipt.lines.map((l, i) => <li key={i} className="flex justify-between"><span>{l.qty}× {l.name}</span><span>{rp(l.qty * l.price)}</span></li>)}</ul>
            <div className="border-t border-pink-100 pt-2">{receipt.disc > 0 && <div className="flex justify-between text-plum-soft"><span>Diskon</span><span>−{rp(receipt.disc)}</span></div>}<div className="flex justify-between text-base font-extrabold"><span>Total ({receipt.pay})</span><span>{rp(receipt.total)}</span></div></div>
            <div className="flex gap-2"><button className="btn btn-ghost flex-1" onClick={() => window.print()}>🖨️ Cetak</button><button className="btn btn-primary flex-1" onClick={() => setReceipt(null)}>Transaksi baru</button></div>
          </div>
        )}
      </Modal>
    </>
  );
}
