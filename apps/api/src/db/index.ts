import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { env, hosted } from '../env';
import * as schema from './schema';

export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  // Serverless instances are many and short-lived: keep few connections and drop them quickly.
  ...(hosted ? { max: 3, idleTimeoutMillis: 5000 } : {}),
});
// An idle connection dropping (e.g. Postgres restarting) must not take the API down; the pool reconnects.
pool.on('error', (err) => console.error('Database connection lost:', err.message));
export const db = drizzle(pool, { schema });
