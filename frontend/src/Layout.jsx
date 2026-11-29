import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from './auth.jsx';

const NAV = [
  { to: '/', label: 'Beranda', icon: '🏠', end: true },
  { to: '/kasir', label: 'Kasir', icon: '🛍️' },
  { to: '/stok', label: 'Stok', icon: '📦' },
  { to: '/pembelian', label: 'Beli', icon: '🧾' },
  { to: '/nota', label: 'Nota', icon: '📒' },
  { to: '/kas', label: 'Kas', icon: '💰', owner: true },
  { to: '/laporan', label: 'Laporan', icon: '📊', owner: true },
  { to: '/analitik', label: 'Analitik', icon: '🔮', owner: true },
  { to: '/produk', label: 'Produk', icon: '🌸' },
  { to: '/pengguna', label: 'Pengguna', icon: '👤', owner: true },
];

export default function Layout() {
  const { user, logout, isOwner } = useAuth();
  const items = NAV.filter((n) => !n.owner || isOwner);
  const link = ({ isActive }) => `flex items-center gap-3 rounded-2xl px-4 py-2.5 text-sm font-bold transition ${isActive ? 'bg-rose-brand text-white shadow-md shadow-pink-200' : 'text-plum hover:bg-pink-100'}`;
  return (
    <div className="min-h-screen md:flex">
      <aside className="hidden w-60 shrink-0 flex-col gap-1 border-r border-pink-100 bg-white/70 p-4 backdrop-blur md:flex" aria-label="Menu utama">
        <div className="mb-4 px-2"><div className="text-2xl font-extrabold text-rose-brand">🌸 Roemah Craft</div><div className="text-xs text-plum-soft">Sistem Manajemen Toko</div></div>
        {items.map((n) => <NavLink key={n.to} to={n.to} end={n.end} className={link}><span aria-hidden>{n.icon}</span>{n.label === 'Beli' ? 'Pembelian' : n.label}</NavLink>)}
        <div className="mt-auto rounded-2xl bg-pink-50 p-3 text-xs"><div className="font-bold">{user.name}</div><div className="text-plum-soft">{isOwner ? 'Owner' : 'Admin / Kasir'}</div><button className="btn btn-ghost mt-2 w-full !min-h-9" onClick={logout}>Keluar</button></div>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-pink-100 bg-white/80 px-4 py-2.5 backdrop-blur md:hidden">
          <div className="font-extrabold text-rose-brand">🌸 Roemah Craft</div>
          <button className="btn btn-ghost !min-h-9 !px-3 text-xs" onClick={logout}>Keluar</button>
        </header>
        <main className="mx-auto max-w-6xl p-4 pb-28 md:p-8"><Outlet /></main>
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-30 flex gap-1 overflow-x-auto border-t border-pink-100 bg-white/95 px-2 py-1.5 backdrop-blur md:hidden" aria-label="Menu bawah">
        {items.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => `flex min-w-16 flex-1 flex-col items-center rounded-2xl px-1 py-1.5 text-[11px] font-bold ${isActive ? 'bg-rose-brand text-white' : 'text-plum-soft'}`}>
            <span className="text-lg" aria-hidden>{n.icon}</span>{n.label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
