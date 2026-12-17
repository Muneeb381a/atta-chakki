import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { fileURLToPath } from 'node:url';
import { db } from '../src/db';

/** Empty database for one test file. Refuses to run against anything but the test database. */
export async function resetDb(): Promise<void> {
  const current = await db.execute<{ name: string }>(sql`select current_database() as name`);
  if (current.rows[0]?.name !== 'chakki_test') throw new Error('resetDb may only run on chakki_test');
  await db.execute(sql`drop schema if exists public cascade`);
  await db.execute(sql`create schema public`);
  await db.execute(sql`drop schema if exists drizzle cascade`);
  await migrate(db, { migrationsFolder: fileURLToPath(new URL('../drizzle', import.meta.url)) });
}
