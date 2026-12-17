import { sql } from 'drizzle-orm';
import { execFile } from 'node:child_process';
import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { db } from '../db';
import { env, hosted } from '../env';
import { HttpError } from '../http';
import { shopToday } from './dates';

const run = promisify(execFile);
const KEEP_DAYS = 30;
const FILE = /^chakki-\d{4}-\d{2}-\d{2}\.dump$/;

/** One file per day, rewritten on every run, so it holds that day's latest state. */
export async function runBackup(): Promise<string> {
  if (hosted) throw new HttpError(409, 'BACKUP_UNAVAILABLE', 'The online version is backed up by the database service');
  await mkdir(env.BACKUP_DIR, { recursive: true });
  const name = `chakki-${shopToday()}.dump`;
  const target = path.join(env.BACKUP_DIR, name);
  const partial = `${target}.partial`;
  const url = new URL(env.DATABASE_URL);
  try {
    // Neon's pooled address is not meant for pg_dump; the direct one has no "-pooler".
    const host = url.hostname.replace('-pooler.', '.');
    const sslmode = url.searchParams.get('sslmode');
    await run('pg_dump', ['-Fc', '-f', partial, '-h', host, '-p', url.port || '5432', '-U', url.username, url.pathname.slice(1)], {
      env: { ...process.env, PGPASSWORD: decodeURIComponent(url.password), ...(sslmode ? { PGSSLMODE: sslmode } : {}) },
    });
    await run('pg_restore', ['--list', partial]); // unreadable file -> throws
    await rename(partial, target);
  } catch (err) {
    await rm(partial, { force: true });
    console.error('Backup failed:', err);
    throw new HttpError(500, 'BACKUP_FAILED', 'Backup failed, see the server log');
  }
  const old = (await readdir(env.BACKUP_DIR)).filter((f) => FILE.test(f)).sort().slice(0, -KEEP_DAYS);
  for (const file of old) await rm(path.join(env.BACKUP_DIR, file));
  return name;
}

async function lastBackupAt(): Promise<Date | null> {
  const files = await readdir(env.BACKUP_DIR).catch(() => [] as string[]);
  const latest = files.filter((f) => FILE.test(f)).sort().at(-1);
  return latest ? (await stat(path.join(env.BACKUP_DIR, latest))).mtime : null;
}

/** The cached wallet must always equal the sum of its ledger. */
export async function walletMismatches() {
  const result = await db.execute<{ id: number; name: string; wallet: string; ledger: string }>(sql`
    select c.id, c.name, c.wallet_kg as wallet, coalesce(sum(l.wheat_kg_delta), 0)::numeric(12,3) as ledger
    from customers c left join ledger_entries l on l.customer_id = c.id
    group by c.id
    having c.wallet_kg <> coalesce(sum(l.wheat_kg_delta), 0)`);
  return result.rows;
}

export async function systemStatus() {
  return {
    backupsEnabled: !hosted,
    lastBackupAt: hosted ? null : await lastBackupAt(),
    walletMismatches: await walletMismatches(),
  };
}

/** Shortly after start and then hourly: the shop PC may well be switched off at night. */
export function scheduleMaintenance(): void {
  const tick = async () => {
    try {
      const bad = await walletMismatches();
      if (bad.length > 0) console.error('WALLET MISMATCH:', bad);
      await runBackup();
    } catch (err) {
      console.error('Maintenance failed:', err instanceof Error ? err.message : err);
    }
  };
  setTimeout(tick, 30_000);
  setInterval(tick, 60 * 60 * 1000);
}
