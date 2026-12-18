import { applyToWallet, type Dec } from '@chakki/calc';
import { and, eq, sql } from 'drizzle-orm';
import { cashEntries, customers, ledgerEntries } from '../db/schema';
import { HttpError, SHOP_ID } from '../http';
import type { Tx } from './audit';
import { shopToday } from './dates';

export type EntryTable = 'deposits' | 'issues' | 'withdrawals' | 'pisai_jobs';

/** Row lock on the customer: every wallet change for one customer happens one at a time. */
export async function lockCustomer(tx: Tx, id: number) {
  const [row] = await tx
    .select()
    .from(customers)
    .where(and(eq(customers.id, id), eq(customers.shopId, SHOP_ID)))
    .for('update');
  if (!row) throw new HttpError(404, 'CUSTOMER_NOT_FOUND', 'Customer not found');
  return row;
}

export async function lockActiveCustomer(tx: Tx, id: number) {
  const row = await lockCustomer(tx, id);
  if (row.archivedAt) throw new HttpError(409, 'CUSTOMER_ARCHIVED', 'Unarchive this customer first');
  return row;
}

export async function nextReceiptNo(tx: Tx, prefix: 'J' | 'A' | 'W' | 'P'): Promise<string> {
  const sequence = `receipt_${prefix.toLowerCase()}_seq`;
  const result = await tx.execute<{ n: string }>(sql`select nextval(${sequence}::regclass) as n`);
  return `${prefix}-${result.rows[0]!.n.padStart(4, '0')}`;
}

export interface LedgerRow {
  type: 'deposit' | 'safai_fee_wallet' | 'issue' | 'withdrawal' | 'pisai_wallet' | 'void';
  delta: Dec;
  voidsEntryId?: number;
  ref: { table: EntryTable; id: number };
}

/** Appends ledger rows and updates the cached balance. Throws if the wallet would go negative. */
export async function postLedger(
  tx: Tx,
  customer: { id: number; walletKg: string },
  rows: LedgerRow[],
): Promise<string> {
  // Credits first: a correction (reverse + re-enter) is judged on its final balance,
  // and no line of the statement ever shows a negative wallet.
  const used = rows.filter((r) => !r.delta.isZero()).sort((a, b) => Number(b.delta.gt(0)) - Number(a.delta.gt(0)));
  if (used.length === 0) return customer.walletKg;
  const balance = applyToWallet(customer.walletKg, used.map((r) => r.delta)).toFixed(3);
  for (const row of used) {
    await tx.insert(ledgerEntries).values({
      shopId: SHOP_ID, customerId: customer.id, type: row.type, wheatKgDelta: row.delta.toFixed(3),
      refTable: row.ref.table, refId: row.ref.id, voidsEntryId: row.voidsEntryId,
    });
  }
  await tx.update(customers).set({ walletKg: balance }).where(eq(customers.id, customer.id));
  return balance;
}

export async function postCash(
  tx: Tx,
  source: 'safai_fee' | 'issue_cash' | 'pisai' | 'void',
  ref: { table: EntryTable; id: number },
  amount: Dec,
): Promise<void> {
  if (amount.isZero()) return;
  await tx.insert(cashEntries).values({
    shopId: SHOP_ID, entryDate: shopToday(), source, amount: amount.toFixed(2), refTable: ref.table, refId: ref.id,
  });
}
