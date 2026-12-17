import { D, reverseDeltas } from '@chakki/calc';
import { and, asc, eq, ne } from 'drizzle-orm';
import { db } from '../db';
import { cashEntries, dayClosings, deposits, issues, ledgerEntries, pisaiJobs, withdrawals } from '../db/schema';
import { HttpError, SHOP_ID } from '../http';
import { audit, type Tx } from './audit';
import { shopToday } from './dates';
import { lockCustomer, postCash, postLedger, type EntryTable, type LedgerRow } from './entry-common';

const TABLES = { deposits, issues, withdrawals, pisai_jobs: pisaiJobs } as const;

/**
 * Marks an entry void and reverses its cash. The wallet rows that reverse it are returned
 * for the caller to post, so a correction can post them together with the new entry.
 */
export async function reverseEntry(tx: Tx, name: EntryTable, id: number, reason?: string) {
  // The four tables share the columns used here (id, shopId, status, customerId, createdAt).
  const table = TABLES[name] as typeof deposits;
  const where = and(eq(table.id, id), eq(table.shopId, SHOP_ID));
  const notFound = new HttpError(404, 'ENTRY_NOT_FOUND', 'Entry not found');

    const [found] = await tx.select().from(table).where(where);
    if (!found) throw notFound;
    // Same lock order as creating an entry: customer first, then the entry.
    const customer = found.customerId ? await lockCustomer(tx, found.customerId) : null;
    const [entry] = await tx.select().from(table).where(where).for('update');
    if (!entry) throw notFound;
    if (entry.status === 'void') throw new HttpError(409, 'ALREADY_VOID', 'This entry is already void');

    const closed = await tx
      .select()
      .from(dayClosings)
      .where(and(eq(dayClosings.shopId, SHOP_ID), eq(dayClosings.entryDate, shopToday(entry.createdAt))));
    if (closed.length > 0 && !reason) {
      throw new HttpError(409, 'REASON_REQUIRED', 'That day is closed; write a reason');
    }

    const ref = { table: name, id };
    const rows: LedgerRow[] = [];
    if (customer) {
      const original = await tx
        .select()
        .from(ledgerEntries)
        .where(and(eq(ledgerEntries.refTable, name), eq(ledgerEntries.refId, id), ne(ledgerEntries.type, 'void')))
        .orderBy(asc(ledgerEntries.id));
      const deltas = reverseDeltas(original.map((r) => r.wheatKgDelta));
      const reversed = [...original].reverse();
      rows.push(...deltas.map((delta, i) => ({ type: 'void' as const, delta, voidsEntryId: reversed[i]!.id, ref })));
    }

    const paid = await tx
      .select()
      .from(cashEntries)
      .where(and(eq(cashEntries.refTable, name), eq(cashEntries.refId, id), ne(cashEntries.source, 'void')));
    // Dated today: that is when the money is handed back.
    for (const row of paid) await postCash(tx, 'void', ref, new D(row.amount).negated());

    const [updated] = await tx.update(table).set({ status: 'void' }).where(where).returning();
    await audit(tx, 'void', name, id, { old: entry, new: updated, reason });
    return { old: entry, entry: updated!, customer, rows };
}

/** "Delete": the entry stays, marked void, and opposite ledger and cash rows are appended. */
export async function voidEntry(name: EntryTable, id: number, reason?: string) {
  return db.transaction(async (tx) => {
    const { entry, customer, rows } = await reverseEntry(tx, name, id, reason);
    const walletKg = customer ? await postLedger(tx, customer, rows) : null;
    return { entry, walletKg };
  });
}
