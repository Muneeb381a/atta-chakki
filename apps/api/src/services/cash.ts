import { D } from '@chakki/calc';
import { and, asc, eq } from 'drizzle-orm';
import { db } from '../db';
import { cashEntries, deposits, issues, pisaiJobs } from '../db/schema';
import { SHOP_ID } from '../http';
import { shopToday } from './dates';

export async function cashRegister(date: string = shopToday()) {
  const rows = await db
    .select()
    .from(cashEntries)
    .where(and(eq(cashEntries.shopId, SHOP_ID), eq(cashEntries.entryDate, date)))
    .orderBy(asc(cashEntries.id));

  const entries = new Map<string, { receiptNo: string; status: 'active' | 'void' }>();
  for (const [name, table] of Object.entries({ deposits, issues, pisai_jobs: pisaiJobs })) {
    const found = await db.select({ id: table.id, receiptNo: table.receiptNo, status: table.status }).from(table);
    for (const r of found) entries.set(`${name}:${r.id}`, { receiptNo: r.receiptNo, status: r.status });
  }

  return {
    date,
    total: rows.reduce((sum, r) => sum.plus(r.amount), new D(0)).toFixed(2),
    entries: rows.map((r) => {
      const entry = entries.get(`${r.refTable}:${r.refId}`);
      return {
        id: r.id,
        createdAt: r.createdAt,
        source: r.source,
        amount: r.amount,
        receiptNo: entry?.receiptNo ?? null,
        refTable: r.refTable,
        refId: r.refId,
        status: entry?.status ?? null,
      };
    }),
  };
}
