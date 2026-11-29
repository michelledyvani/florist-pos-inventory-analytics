import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { authenticate, requireRole } from './lib/auth.js';
import { AppError } from './lib/errors.js';
import { query } from './lib/db.js';
import auth from './routes/auth.js';
import users from './routes/users.js';
import items from './routes/items.js';
import sales from './routes/sales.js';
import purchases from './routes/purchases.js';
import stock from './routes/stock.js';
import finance from './routes/finance.js';
import reports from './routes/reports.js';
import dashboard from './routes/dashboard.js';
import analytics from './routes/analytics.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (process.env.TRUST_PROXY) app.set('trust proxy', 1); // di belakang proxy hosting: IP asli untuk pembatas login
  app.use(helmet());
  app.use(cors({ origin: (process.env.CORS_ORIGIN || 'http://localhost:5173').split(','), credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  // Pertahanan CSRF sederhana: request yang mengubah data wajib membawa header khusus (tidak bisa dikirim form lintas situs).
  app.use((req, _res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && req.get('X-Requested-With') !== 'rcms') throw new AppError(403, 'CSRF_BLOCKED', 'Header X-Requested-With wajib');
    next();
  });
  const v1 = express.Router();
  v1.get('/health', async (_q, res) => { await query('SELECT 1'); res.json({ status: 'ok', time: new Date().toISOString() }); });
  v1.use('/auth', auth);
  v1.use(authenticate);
  v1.use('/dashboard', dashboard);
  v1.use('/items', items);
  v1.use('/sales', sales);
  v1.use('/purchases', purchases);
  v1.use('/stock', stock);
  v1.use('/users', requireRole('owner'), users);
  v1.use('/finance', requireRole('owner'), finance);
  v1.use('/reports', requireRole('owner'), reports);
  v1.use('/analytics', requireRole('owner'), analytics);
  app.use('/api/v1', v1);
  app.use((_req, _res, next) => next(new AppError(404, 'NOT_FOUND', 'Endpoint tidak ada')));
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err instanceof AppError) return res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
    if (err.code === '23000') return res.status(409).json({ error: { code: 'APPEND_ONLY', message: err.message } });
    if (err.code === '23514' || err.code === '23503') return res.status(409).json({ error: { code: 'CONSTRAINT_VIOLATION', message: 'Data melanggar aturan basis data' } });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: { code: 'BAD_JSON', message: 'JSON tidak valid' } });
    console.error(err);
    res.status(500).json({ error: { code: 'INTERNAL', message: 'Terjadi kesalahan di server' } });
  });
  return app;
}
