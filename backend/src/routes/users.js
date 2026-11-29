import { Router } from 'express';
import { z } from 'zod';
import { query } from '../lib/db.js';
import { validate, intId } from '../lib/validate.js';
import { hashPassword } from '../lib/auth.js';
import { notFound, conflict } from '../lib/errors.js';

const r = Router();
r.get('/', async (_q, res) => res.json({ data: (await query('SELECT id,name,email,role,active,created_at FROM users ORDER BY id')).rows }));
r.post('/', validate(z.object({ name: z.string().min(2).max(80), email: z.email(), password: z.string().min(8).max(100), role: z.enum(['owner', 'admin']) })), async (req, res) => {
  const b = req.valid.body;
  try {
    const { rows } = await query('INSERT INTO users(name,email,password_hash,role) VALUES ($1,lower($2),$3,$4) RETURNING id,name,email,role,active', [b.name, b.email, hashPassword(b.password), b.role]);
    res.status(201).json({ data: rows[0] });
  } catch (e) { if (e.code === '23505') throw conflict('EMAIL_EXISTS', 'Email sudah terdaftar'); throw e; }
});
r.patch('/:id', validate(z.object({ name: z.string().min(2).max(80).optional(), role: z.enum(['owner', 'admin']).optional(), active: z.boolean().optional(), password: z.string().min(8).max(100).optional() })), async (req, res) => {
  const id = intId.parse(req.params.id), b = req.valid.body;
  if (id === req.user.id && (b.active === false || (b.role && b.role !== 'owner'))) throw conflict('SELF_LOCKOUT', 'Anda tidak bisa menonaktifkan atau menurunkan akun sendiri');
  const { rows } = await query(
    `UPDATE users SET name=COALESCE($2,name), role=COALESCE($3,role), active=COALESCE($4,active), password_hash=COALESCE($5,password_hash) WHERE id=$1 RETURNING id,name,email,role,active`,
    [id, b.name ?? null, b.role ?? null, b.active ?? null, b.password ? hashPassword(b.password) : null]);
  if (!rows[0]) throw notFound();
  res.json({ data: rows[0] });
});
export default r;
