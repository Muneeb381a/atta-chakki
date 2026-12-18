import { and, desc, eq, getTableColumns, gte } from 'drizzle-orm';
import { db } from '../db';
import { customers, deposits, issues, pisaiJobs, withdrawals } from '../db/schema';
import { HttpError, SHOP_ID } from '../http';
import { shopToday } from './dates';
import type { EntryTable } from './entry-common';
import { daySummary, heldWheatKg } from './reports';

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
    .select({ ...getTableColumns(pisaiJobs), customerName: customers.name })
    .from(pisaiJobs)
    .leftJoin(customers, eq(customers.id, pisaiJobs.customerId))
    .where(and(eq(pisaiJobs.shopId, SHOP_ID), gte(pisaiJobs.createdAt, startOfToday())))
    .orderBy(desc(pisaiJobs.id));
}

export async function dashboard() {
  return { ...(await daySummary(shopToday())), heldKg: await heldWheatKg() };
}
