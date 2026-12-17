import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

export default async function setup() {
  const target = new URL(process.env.TEST_DATABASE_URL!);
  const admin = new URL(target);
  admin.pathname = '/postgres';

  const client = new pg.Client({ connectionString: admin.href });
  await client.connect();
  await client.query('DROP DATABASE IF EXISTS chakki_test WITH (FORCE)');
  await client.query('CREATE DATABASE chakki_test');
  await client.end();

  const pool = new pg.Pool({ connectionString: target.href });
  await migrate(drizzle(pool), { migrationsFolder: fileURLToPath(new URL('../drizzle', import.meta.url)) });
  await pool.end();
}
