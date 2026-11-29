import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { AppError, forbidden } from './errors.js';

const SECRET = process.env.JWT_SECRET || 'dev-only-secret-ganti-di-produksi';
export const COOKIE = 'rcms_token';
export const COOKIE_OPTS = () => ({ httpOnly: true, sameSite: process.env.COOKIE_SAMESITE || 'lax', secure: process.env.NODE_ENV === 'production' || process.env.COOKIE_SAMESITE === 'none', maxAge: 8 * 3600 * 1000, path: '/' });

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `scrypt$${salt}$${crypto.scryptSync(pw, salt, 64).toString('hex')}`;
}
export function verifyPassword(pw, stored) {
  const [alg, salt, hash] = String(stored).split('$');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  const a = Buffer.from(hash, 'hex'), b = crypto.scryptSync(pw, salt, 64);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
export const signToken = (u) => jwt.sign({ sub: u.id, role: u.role, name: u.name }, SECRET, { expiresIn: '8h' });

export const verifyToken = (t) => jwt.verify(t, SECRET);

export function authenticate(req, _res, next) {
  const t = req.cookies?.[COOKIE];
  if (!t) throw new AppError(401, 'UNAUTHENTICATED', 'Silakan login dulu');
  try {
    const p = jwt.verify(t, SECRET);
    req.user = { id: p.sub, role: p.role, name: p.name };
    next();
  } catch {
    throw new AppError(401, 'UNAUTHENTICATED', 'Sesi habis, silakan login lagi');
  }
}
export const requireRole = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.user.role)) throw forbidden('Fitur ini hanya untuk ' + roles.join('/'));
  next();
};
