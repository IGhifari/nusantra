import pg from 'pg';
import { env } from './env.js';
import type { HealthCheckRow } from '../types/db.js';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: env.databaseUrl,
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err);
});

export async function checkDbHealth(): Promise<boolean> {
  const result = await pool.query<HealthCheckRow>('SELECT 1 AS ok');
  return result.rows[0]?.ok === 1;
}
