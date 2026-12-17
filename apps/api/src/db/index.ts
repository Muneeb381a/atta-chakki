import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { env } from '../env';
import * as schema from './schema';

export const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
// An idle connection dropping (e.g. Postgres restarting) must not take the API down; the pool reconnects.
pool.on('error', (err) => console.error('Database connection lost:', err.message));
export const db = drizzle(pool, { schema });
