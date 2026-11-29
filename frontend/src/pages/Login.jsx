import { useState } from 'react';
import { useAuth } from '../auth.jsx';
import { errMsg } from '../api.js';

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    try { await login(email, password); } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); }
  }
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={submit} className="card w-full max-w-sm p-7" aria-label="Form masuk">
        <div className="text-center"><div className="text-5xl">🌸</div><h1 className="mt-2 text-2xl font-extrabold text-rose-brand">Roemah Craft</h1><p className="text-sm text-plum-soft">Masuk untuk mengelola toko</p></div>
        <div className="mt-6 space-y-4">
          <div><label className="label" htmlFor="email">Email</label><input id="email" className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="nama@roemahcraft.id" /></div>
          <div><label className="label" htmlFor="pw">Kata sandi</label><input id="pw" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
          {err && <p role="alert" className="rounded-2xl bg-red-50 px-3 py-2 text-sm font-bold text-red-700">{err}</p>}
          <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Masuk…' : 'Masuk'}</button>
        </div>
        <p className="mt-5 rounded-2xl bg-pink-50 p-3 text-xs text-plum-soft">Mode demo (data simulasi):<br />owner@roemahcraft.id / Owner#2026<br />kasir@roemahcraft.id / Kasir#2026</p>
      </form>
    </div>
  );
}
