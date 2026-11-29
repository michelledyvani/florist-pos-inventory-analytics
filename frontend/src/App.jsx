import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import Layout from './Layout.jsx';
import { Spinner } from './ui.jsx';
import Login from './pages/Login.jsx';
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Kasir = lazy(() => import('./pages/Kasir.jsx'));
const Stok = lazy(() => import('./pages/Stok.jsx'));
const Pembelian = lazy(() => import('./pages/Pembelian.jsx'));
const Nota = lazy(() => import('./pages/Nota.jsx'));
const Kas = lazy(() => import('./pages/Kas.jsx'));
const Laporan = lazy(() => import('./pages/Laporan.jsx'));
const Analitik = lazy(() => import('./pages/Analitik.jsx'));
const Produk = lazy(() => import('./pages/Produk.jsx'));
const Pengguna = lazy(() => import('./pages/Pengguna.jsx'));

const OwnerOnly = ({ children }) => { const { isOwner } = useAuth(); return isOwner ? children : <Navigate to="/" replace />; };

export default function App() {
  const { user } = useAuth();
  if (user === undefined) return <Spinner label="Membuka toko…" />;
  if (!user) return <Login />;
  return (
    <Suspense fallback={<Spinner />}>
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="kasir" element={<Kasir />} />
        <Route path="stok" element={<Stok />} />
        <Route path="pembelian" element={<Pembelian />} />
        <Route path="nota" element={<Nota />} />
        <Route path="produk" element={<Produk />} />
        <Route path="kas" element={<OwnerOnly><Kas /></OwnerOnly>} />
        <Route path="laporan" element={<OwnerOnly><Laporan /></OwnerOnly>} />
        <Route path="analitik" element={<OwnerOnly><Analitik /></OwnerOnly>} />
        <Route path="pengguna" element={<OwnerOnly><Pengguna /></OwnerOnly>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
    </Suspense>
  );
}
