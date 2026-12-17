import { and, asc, desc, eq, ilike, or, sql } from 'drizzle-orm';
import { db } from '../db';
import { customers, deposits, issues, pisaiJobs, withdrawals } from '../db/schema';
import { SHOP_ID } from '../http';

const KINDS = { deposits, issues, withdrawals, pisai: pisaiJobs } as const;
const day = (at: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(at);

/** Customers by name or phone, and entries by receipt number. */
export async function search(q: string) {
  const pattern = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  // "03001234567" should find "0300 1234567".
  const digits = /^[\d\s+-]+$/.test(q) ? q.replace(/\D/g, '') : '';

  const found = await db
    .select()
    .from(customers)
    .where(
      and(
        eq(customers.shopId, SHOP_ID),
        or(
          ilike(customers.name, pattern),
          ilike(customers.phone, pattern),
          digits.length >= 3 ? sql`regexp_replace(${customers.phone}, '[^0-9]', '', 'g') like ${`%${digits}%`}` : undefined,
        ),
      ),
    )
    .orderBy(asc(customers.name), asc(customers.id))
    .limit(6);

  const perKind = await Promise.all(
    (Object.keys(KINDS) as (keyof typeof KINDS)[]).map(async (kind) => {
      // The four entry tables share the columns used here.
      const table = KINDS[kind] as typeof deposits;
      const rows = await db
        .select({
          id: table.id,
          receiptNo: table.receiptNo,
          status: table.status,
          createdAt: table.createdAt,
          customerId: table.customerId,
          name: customers.name,
        })
        .from(table)
        .leftJoin(customers, eq(customers.id, table.customerId))
        .where(and(eq(table.shopId, SHOP_ID), ilike(table.receiptNo, pattern)))
        .orderBy(desc(table.id))
        .limit(6);
      return rows.map((r) => ({ kind, ...r }));
    }),
  );

  return {
    customers: found.map((c) => ({ id: c.id, name: c.name, phone: c.phone, walletKg: c.walletKg, archived: c.archivedAt !== null })),
    receipts: perKind
      .flat()
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 8)
      .map(({ createdAt, ...r }) => ({ ...r, date: day(createdAt) })),
  };
}
