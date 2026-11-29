import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { errMsg } from './api.js';

/* ---------- Toast ---------- */
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [list, setList] = useState([]);
  const push = useCallback((msg, kind = 'ok') => {
    const id = Math.random();
    setList((l) => [...l, { id, msg, kind }]);
    setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), 4500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-20 left-1/2 z-50 flex w-[92vw] max-w-md -translate-x-1/2 flex-col gap-2 md:bottom-6" role="status" aria-live="polite">
        {list.map((t) => (
          <div key={t.id} className={`rounded-2xl px-4 py-3 text-sm font-bold shadow-lg ${t.kind === 'err' ? 'bg-red-600 text-white' : 'bg-rose-brand text-white'}`}>{t.kind === 'err' ? '⚠️ ' : '✓ '}{t.msg}</div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------- Data fetching: loading / error / empty states ---------- */
export function useFetch(fn, deps = []) {
  const [state, set] = useState({ data: null, loading: true, error: null });
  const run = useCallback(async () => {
    set((s) => ({ ...s, loading: true, error: null }));
    try { set({ data: await fn(), loading: false, error: null }); }
    catch (e) { set({ data: null, loading: false, error: errMsg(e), code: e?.response?.status }); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { run(); }, [run]);
  return { ...state, reload: run };
}

export function Spinner({ label = 'Memuat…' }) {
  return <div className="flex items-center justify-center gap-3 py-10 text-plum-soft" role="status"><span className="h-5 w-5 animate-spin rounded-full border-4 border-pink-200 border-t-rose-brand" />{label}</div>;
}
export function ErrorBox({ message, onRetry }) {
  return (
    <div className="card p-6 text-center" role="alert">
      <div className="text-3xl">🥀</div>
      <p className="mt-2 text-sm font-bold text-red-700">{message}</p>
      {onRetry && <button className="btn btn-soft mt-3" onClick={onRetry}>Coba lagi</button>}
    </div>
  );
}
export const Empty = ({ icon = '🌷', title, hint }) => (
  <div className="py-10 text-center"><div className="text-4xl">{icon}</div><p className="mt-2 font-bold">{title}</p>{hint && <p className="text-sm text-plum-soft">{hint}</p>}</div>
);
/** Bungkus tampilan data: tangani loading, error, dan kosong sekaligus. */
export function Async({ q, empty, children }) {
  if (q.loading && !q.data) return <Spinner />;
  if (q.error) return <ErrorBox message={q.error} onRetry={q.reload} />;
  if (empty && (!q.data || (Array.isArray(q.data) && !q.data.length))) return empty;
  return children(q.data);
}

/* ---------- Komponen kecil ---------- */
export const PageHeader = ({ title, subtitle, children }) => (
  <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
    <div><h1 className="text-2xl font-extrabold text-plum md:text-3xl">{title}</h1>{subtitle && <p className="text-sm text-plum-soft">{subtitle}</p>}</div>
    <div className="flex flex-wrap gap-2">{children}</div>
  </div>
);
export const Stat = ({ label, value, hint, tone = 'pink' }) => (
  <div className="card p-4">
    <div className="text-xs font-bold text-plum-soft">{label}</div>
    <div className={`mt-1 text-xl font-extrabold md:text-2xl ${tone === 'lilac' ? 'text-lilac-500' : tone === 'green' ? 'text-teal-700' : 'text-rose-brand'}`}>{value}</div>
    {hint && <div className="mt-0.5 text-xs text-plum-soft">{hint}</div>}
  </div>
);
const BADGE = { HABIS: 'bg-red-100 text-red-700', MENIPIS: 'bg-amber-100 text-amber-800', AMAN: 'bg-emerald-100 text-emerald-800', Completed: 'bg-emerald-100 text-emerald-800', Cancelled: 'bg-gray-200 text-gray-700', Refunded: 'bg-amber-100 text-amber-800' };
const ICON = { HABIS: '⛔', MENIPIS: '⚠️', AMAN: '✅', Completed: '✅', Cancelled: '✖️', Refunded: '↩️' };
export const Badge = ({ kind, children }) => <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${BADGE[kind] || 'bg-pink-100 text-rose-deep'}`}><span aria-hidden>{ICON[kind]}</span>{children ?? kind}</span>;

export function Modal({ open, onClose, title, children, wide }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const h = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h); ref.current?.focus();
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-plum/40 p-0 md:items-center md:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={`max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl md:rounded-3xl ${wide ? 'md:max-w-3xl' : 'md:max-w-md'}`}>
        <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-extrabold">{title}</h2><button className="btn btn-ghost !min-h-9 !px-3" onClick={onClose} aria-label="Tutup">✕</button></div>
        {children}
      </div>
    </div>
  );
}
export const Field = ({ label, children, hint }) => <label className="block"><span className="label">{label}</span>{children}{hint && <span className="mt-1 block text-xs text-plum-soft">{hint}</span>}</label>;
export const Table = ({ head, children }) => (
  <div className="overflow-x-auto rounded-2xl"><table className="w-full min-w-[540px]"><thead><tr className="bg-pink-50">{head.map((h, i) => <th key={i} className="th">{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>
);
export const Pager = ({ page, total, size, onPage }) => {
  const pages = Math.max(1, Math.ceil(total / size));
  return <div className="mt-3 flex items-center justify-between text-sm"><span className="text-plum-soft">{total} data</span><div className="flex items-center gap-2"><button className="btn btn-ghost !min-h-9" disabled={page <= 1} onClick={() => onPage(page - 1)}>‹</button><span>{page}/{pages}</span><button className="btn btn-ghost !min-h-9" disabled={page >= pages} onClick={() => onPage(page + 1)}>›</button></div></div>;
};
/** Tombol dengan status "sedang mengirim" supaya tidak terklik dua kali. */
export function SubmitButton({ busy, children, ...p }) {
  return <button {...p} disabled={busy || p.disabled} className={p.className || 'btn btn-primary'}>{busy ? 'Menyimpan…' : children}</button>;
}
