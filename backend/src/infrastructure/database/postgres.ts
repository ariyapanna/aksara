import { Pool, type PoolClient } from 'pg';

export const postgres = new Pool({
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 5432),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  max: 5,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  // Tanpa batas ini, query ke database yang macet menggantung selamanya
  // dan request client ikut tersangkut.
  statement_timeout: 8_000,
  query_timeout: 10_000,
  keepAlive: true,
});

postgres.on('error', error => {
  console.error('Unexpected PostgreSQL pool error:', error);
});

// Menjalankan `work` dalam satu transaksi; rollback otomatis bila melempar error.
export async function withTransaction<T>(
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await postgres.connect();

  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
