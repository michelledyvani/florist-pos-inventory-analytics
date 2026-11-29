import { z } from 'zod';
import { badRequest } from './errors.js';

export const validate = (schema, where = 'body') => (req, _res, next) => {
  const r = schema.safeParse(req[where]);
  if (!r.success) {
    throw badRequest('Input tidak valid', r.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })));
  }
  // Express 5: req.query read-only, simpan hasil di req.valid
  req.valid = { ...(req.valid || {}), [where]: r.data };
  next();
};
export const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'format YYYY-MM-DD');
export const pay = z.enum(['Tunai', 'QRIS', 'Transfer Bank', 'E-Wallet']);
export const intId = z.coerce.number().int().positive();
export const today = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10); // WIB
