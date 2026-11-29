import pg from 'pg';
// BIGINT/NUMERIC dikembalikan sebagai angka JS (nominal rupiah masih jauh di bawah 2^53); DATE tetap string YYYY-MM-DD.
pg.types.setTypeParser(20, Number);
pg.types.setTypeParser(1700, Number);
pg.types.setTypeParser(1082, (v) => v);

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/rcms',
  max: 10,
});

export const query = (text, params) => pool.query(text, params);

/** Jalankan fn dalam satu transaksi database. Rollback otomatis jika ada error. */
export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
