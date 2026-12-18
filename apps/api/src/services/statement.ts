import { applyToWallet } from '@chakki/calc';
import { and, asc, eq } from 'drizzle-orm';
import { db } from '../db';
import { deposits, issues, ledgerEntries, pisaiJobs, withdrawals } from '../db/schema';
import { SHOP_ID } from '../http';
import { getCustomer } from './customers';
import { shopToday } from './dates';

/** Wallet history with a running balance. Dates are shop (Karachi) dates, both inclusive. */
export async function statement(customerId: number, from?: string, to?: string) {
  const customer = await getCustomer(customerId);
  const receipts = new Map<string, string>();
  for (const [name, table] of Object.entries({ deposits, issues, withdrawals, pisai_jobs: pisaiJobs })) {
    const found = await db
      .select({ id: table.id, receiptNo: table.receiptNo })
      .from(table)
      .where(eq(table.customerId, customerId));
    for (const r of found) receipts.set(`${name}:${r.id}`, r.receiptNo);
  }

  const ledger = await db
    .select()
    .from(ledgerEntries)
    .where(and(eq(ledgerEntries.shopId, SHOP_ID), eq(ledgerEntries.customerId, customerId)))
    .orderBy(asc(ledgerEntries.id));

  let balance = '0.000';
  let openingKg = '0.000';
  const rows = [];
  for (const row of ledger) {
    const date = shopToday(row.createdAt);
    balance = applyToWallet(balance, [row.wheatKgDelta]).toFixed(3);
    if (from && date < from) openingKg = balance;
    else if (!to || date <= to) {
      rows.push({
        id: row.id,
        date,
        createdAt: row.createdAt,
        type: row.type,
        receiptNo: receipts.get(`${row.refTable}:${row.refId}`) ?? null,
        refTable: row.refTable,
        refId: row.refId,
        deltaKg: row.wheatKgDelta,
        balanceKg: balance,
      });
    }
  }
  return { customer, openingKg, rows };
}
