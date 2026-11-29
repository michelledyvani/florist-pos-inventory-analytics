import { conflict, badRequest } from './errors.js';

/** Harus dipanggil di awal transaksi. Header Idempotency-Key wajib untuk request yang membuat transaksi. */
export async function claimKey(client, req, endpoint) {
  const key = req.get('Idempotency-Key');
  if (!key || key.length < 8 || key.length > 100) throw badRequest('Header Idempotency-Key wajib (8-100 karakter)');
  const r = await client.query(
    'INSERT INTO submission_keys(key, user_id, endpoint) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING RETURNING key',
    [key, req.user.id, endpoint],
  );
  if (r.rowCount === 0) {
    const old = await client.query('SELECT response FROM submission_keys WHERE key=$1 AND user_id=$2', [key, req.user.id]);
    throw conflict('DUPLICATE_SUBMISSION', 'Transaksi ini sudah pernah dikirim', { previous: old.rows[0]?.response || null });
  }
  return key;
}
export const saveResponse = (client, req, key, body) =>
  client.query('UPDATE submission_keys SET response=$3 WHERE key=$1 AND user_id=$2', [key, req.user.id, JSON.stringify(body)]);
