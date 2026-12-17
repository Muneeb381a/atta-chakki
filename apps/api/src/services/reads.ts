import { D, type Dec } from '@chakki/calc';
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { db } from '../db';
import { cashEntries, customers, deposits, issues, pisaiJobs, withdrawals } from '../db/schema';
import { HttpError, SHOP_ID } from '../http';
import { shopToday } from './dates';
import type { EntryTable } from './entry-common';

const TABLES = { deposits, issues, withdrawals, pisai_jobs: pisaiJobs } as const;

export async function getEntry(name: EntryTable, id: number) {
  const table = TABLES[name] as typeof deposits;
  const [row] = await db.select().from(table).where(and(eq(table.id, id), eq(table.shopId, SHOP_ID)));
  if (!row) throw new HttpError(404, 'ENTRY_NOT_FOUND', 'Entry not found');
  return row;
}

// Start of the shop's day as an instant. Pakistan is UTC+5 with no daylight saving.
const startOfToday = () => new Date(`${shopToday()}T00:00:00+05:00`);

export async function todaysPisai() {
  return db
    .select()
    .from(pisaiJobs)
    .where(and(eq(pisaiJobs.shopId, SHOP_ID), gte(pisaiJobs.createdAt, startOfToday())))
    .orderBy(desc(pisaiJobs.id));
}

const sum = (values: string[]): Dec => values.reduce((total, v) => total.plus(v), new D(0));

export async function dashboard() {
  const since = startOfToday();
  const active = async <T extends typeof deposits>(table: T) =>
    db.select().from(table as typeof deposits)
      .where(and(eq(table.shopId, SHOP_ID), eq(table.status, 'active'), gte(table.createdAt, since)));
  const [dep, iss, pis, cash, held] = await Promise.all([
    active(deposits),
    active(issues as unknown as typeof deposits) as unknown as Promise<(typeof issues.$inferSelect)[]>,
    active(pisaiJobs as unknown as typeof deposits) as unknown as Promise<(typeof pisaiJobs.$inferSelect)[]>,
    db.select().from(cashEntries).where(and(eq(cashEntries.shopId, SHOP_ID), eq(cashEntries.entryDate, shopToday()))),
    db.select({ kg: sql<string>`coalesce(sum(${customers.walletKg}), 0)` }).from(customers)
      .where(eq(customers.shopId, SHOP_ID)),
  ]);
  return {
    date: shopToday(),
    depositsKg: sum(dep.map((d) => d.netKg)).toFixed(3),
    attaKg: sum(iss.map((i) => i.attaKg)).toFixed(3),
    pisaiKg: sum(pis.map((p) => p.netKg)).toFixed(3),
    kachraKg: sum([...dep, ...pis].map((e) => e.kachraKg)).toFixed(3),
    cash: sum(cash.map((c) => c.amount)).toFixed(2),
    heldKg: new D(held[0]!.kg).toFixed(3),
  };
}
