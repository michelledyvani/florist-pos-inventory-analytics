import { rp, rpShort, fmtDate } from './format.js';
test('rp memakai pemisah ribuan Indonesia', () => { expect(rp(1250000)).toBe('Rp1.250.000'); expect(rp(0)).toBe('Rp0'); expect(rp(undefined)).toBe('Rp0'); });
test('rpShort meringkas jutaan dan miliaran', () => { expect(rpShort(66510000)).toBe('Rp66,5 jt'); expect(rpShort(1250000000)).toBe('Rp1,25 M'); expect(rpShort(-4200000)).toBe('-Rp4,2 jt'); expect(rpShort(5000)).toBe('Rp5.000'); });
test('fmtDate menampilkan tanggal Indonesia', () => { expect(fmtDate('2026-03-05')).toMatch(/05/); expect(fmtDate(null)).toBe('-'); });
