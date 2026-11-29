import { useState } from 'react';
import { api, errMsg } from '../api.js';
import { Async, PageHeader, Modal, Field, Table, Badge, useFetch, useToast, SubmitButton } from '../ui.jsx';
import { fmtDate } from '../format.js';

export default function Pengguna() {
  const toast = useToast(); const q = useFetch(async () => (await api.get('/users')).data.data, []);
  const [open, setOpen] = useState(false), [f, setF] = useState({ name: '', email: '', password: '', role: 'admin' }), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  async function add(e) { e.preventDefault(); setBusy(true); setErr(''); try { await api.post('/users', f); setOpen(false); setF({ name: '', email: '', password: '', role: 'admin' }); q.reload(); toast('Pengguna ditambahkan'); } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); } }
  async function toggle(u) { try { await api.patch('/users/' + u.id, { active: !u.active }); q.reload(); toast(u.active ? 'Akun dinonaktifkan' : 'Akun diaktifkan'); } catch (x) { toast(errMsg(x), 'err'); } }
  return (
    <>
      <PageHeader title="Pengguna 👤" subtitle="Owner mengelola akun. Admin = kasir (tidak bisa melihat keuangan)."><button className="btn btn-primary" onClick={() => setOpen(true)}>＋ Tambah pengguna</button></PageHeader>
      <div className="card p-3"><Async q={q}>{(rows) => <Table head={['Nama', 'Email', 'Peran', 'Status', 'Dibuat', '']}>{rows.map((u) => <tr key={u.id}><td className="td font-bold">{u.name}</td><td className="td">{u.email}</td><td className="td">{u.role === 'owner' ? 'Owner' : 'Admin / Kasir'}</td><td className="td"><Badge kind={u.active ? 'AMAN' : 'Cancelled'}>{u.active ? 'Aktif' : 'Nonaktif'}</Badge></td><td className="td">{fmtDate(u.created_at)}</td><td className="td"><button className="btn btn-ghost !min-h-9" onClick={() => toggle(u)}>{u.active ? 'Nonaktifkan' : 'Aktifkan'}</button></td></tr>)}</Table>}</Async></div>
      <Modal open={open} onClose={() => setOpen(false)} title="Tambah pengguna">
        <form onSubmit={add} className="space-y-3">
          <Field label="Nama"><input className="input" required minLength={2} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
          <Field label="Email"><input className="input" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label="Kata sandi" hint="Minimal 8 karakter"><input className="input" type="password" required minLength={8} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
          <Field label="Peran"><select className="input" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="admin">Admin / Kasir</option><option value="owner">Owner</option></select></Field>
          {err && <p role="alert" className="rounded-2xl bg-red-50 p-3 text-sm font-bold text-red-700">{err}</p>}
          <SubmitButton busy={busy} className="btn btn-primary w-full">Simpan</SubmitButton>
        </form>
      </Modal>
    </>
  );
}
