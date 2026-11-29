import axios from 'axios';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api/v1',
  withCredentials: true,
  headers: { 'X-Requested-With': 'rcms' },
});

/** Ambil pesan error yang ramah dari respons API. */
export function errMsg(e) {
  const d = e?.response?.data?.error;
  if (d) return d.message + (d.code === 'INSUFFICIENT_STOCK' && d.details?.length ? '' : '');
  if (e?.code === 'ERR_NETWORK') return 'Tidak bisa terhubung ke server. Cek koneksi lalu coba lagi.';
  return e?.message || 'Terjadi kesalahan';
}
export const errCode = (e) => e?.response?.data?.error?.code;
export const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `k-${Date.now()}-${Math.random().toString(36).slice(2)}`);
export const withKey = (key) => ({ headers: { 'Idempotency-Key': key } });
