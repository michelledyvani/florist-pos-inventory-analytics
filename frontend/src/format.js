export const rp = (n) => 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID');
export const rpShort = (n) => {
  const v = Number(n) || 0, a = Math.abs(v), s = v < 0 ? '-' : '';
  if (a >= 1e9) return `${s}Rp${(a / 1e9).toFixed(2).replace('.', ',')} M`;
  if (a >= 1e6) return `${s}Rp${(a / 1e6).toFixed(1).replace('.', ',')} jt`;
  return rp(v);
};
export const num = (n) => Math.round(Number(n) || 0).toLocaleString('id-ID');
export const fmtDate = (d) => (d ? new Date(String(d).slice(0, 10) + 'T00:00:00').toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '-');
export const todayStr = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
export const monthStart = () => todayStr().slice(0, 8) + '01';
