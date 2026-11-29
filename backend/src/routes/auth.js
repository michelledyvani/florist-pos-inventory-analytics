import { Router } from 'express';
import { z } from 'zod';
import { query } from '../lib/db.js';
import { validate } from '../lib/validate.js';
import { AppError } from '../lib/errors.js';
import { verifyPassword, signToken, verifyToken, COOKIE, COOKIE_OPTS } from '../lib/auth.js';

const r = Router();
const fails = new Map(); // pembatas sederhana: maks 5 gagal / 15 menit per email+IP
const key = (req, email) => `${req.ip}|${email.toLowerCase()}`;

r.post('/login', validate(z.object({ email: z.email(), password: z.string().min(1) })), async (req, res) => {
  const { email, password } = req.valid.body, k = key(req, email), f = fails.get(k);
  if (f && f.n >= 5 && Date.now() - f.t < 15 * 60e3) throw new AppError(429, 'TOO_MANY_ATTEMPTS', 'Terlalu banyak percobaan, coba lagi 15 menit lagi');
  const { rows } = await query('SELECT * FROM users WHERE lower(email)=lower($1) AND active', [email]);
  const u = rows[0];
  if (!u || !verifyPassword(password, u.password_hash)) {
    fails.set(k, { n: (f && Date.now() - f.t < 15 * 60e3 ? f.n : 0) + 1, t: Date.now() });
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email atau kata sandi salah');
  }
  fails.delete(k);
  res.cookie(COOKIE, signToken(u), COOKIE_OPTS());
  res.json({ user: { id: u.id, name: u.name, email: u.email, role: u.role } });
});
r.post('/logout', (_req, res) => { res.clearCookie(COOKIE, { path: '/' }); res.json({ ok: true }); });
// Dipakai frontend untuk mengecek sesi saat dibuka: tanpa sesi -> 200 {user:null} (bukan 401) supaya konsol browser bersih.
r.get('/me', async (req, res) => {
  const tok = req.cookies?.[COOKIE]; let id = null;
  if (tok) { try { id = verifyToken(tok).sub; } catch { id = null; } }
  if (!id) return res.json({ user: null });
  const { rows } = await query('SELECT id,name,email,role FROM users WHERE id=$1 AND active', [id]);
  res.json({ user: rows[0] || null });
});
export default r;
