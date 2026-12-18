import { and, desc, eq, gte, ilike, lt, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../db';
import { customers, deposits, issues, pisaiJobs, withdrawals } from '../db/schema';
import { SHOP_ID } from '../http';
import { shopToday } from './dates';

export type LogKind = 'deposits' | 'issues' | 'withdrawals' | 'pisai';
export const LOG_LIMIT = 500;

// Pakistan is UTC+5 with no daylight saving.
const dayStart = (date: string) => new Date(`${date}T00:00:00+05:00`);
const dayEnd = (date: string) => new Date(dayStart(date).getTime() + 24 * 60 * 60 * 1000);

/** Every entry of the four kinds, newest first, so any of them can be found, corrected or cancelled. */
export async function entryLog(opts: { from?: string; to?: string; kind?: LogKind; q?: string }) {
  const pattern = opts.q ? `%${opts.q.replace(/[\\%_]/g, '\\$&')}%` : undefined;
  const within = (table: { shopId: any; createdAt: any }, ...more: (SQL | undefined)[]) =>
    and(
      eq(table.shopId, SHOP_ID),
      opts.from ? gte(table.createdAt, dayStart(opts.from)) : undefined,
      opts.to ? lt(table.createdAt, dayEnd(opts.to)) : undefined,
      ...more,
    );
  const wanted = (kind: LogKind) => !opts.kind || opts.kind === kind;
  const none = Promise.resolve([] as never[]);

  const [dep, iss, ret, pis] = await Promise.all([
    wanted('deposits')
      ? db
          .select({
            id: deposits.id, receiptNo: deposits.receiptNo, status: deposits.status, createdAt: deposits.createdAt,
            customerId: deposits.customerId, name: customers.name, label: sql<string | null>`null`,
            kg: deposits.netKg,
            cash: sql<string>`case when ${deposits.safaiFeeMode} = 'cash' then ${deposits.safaiFee} else 0 end`,
          })
          .from(deposits)
          .leftJoin(customers, eq(customers.id, deposits.customerId))
          .where(within(deposits, pattern ? or(ilike(deposits.receiptNo, pattern), ilike(customers.name, pattern)) : undefined))
          .orderBy(desc(deposits.createdAt), desc(deposits.id))
          .limit(LOG_LIMIT)
      : none,
    wanted('issues')
      ? db
          .select({
            id: issues.id, receiptNo: issues.receiptNo, status: issues.status, createdAt: issues.createdAt,
            customerId: issues.customerId, name: customers.name, label: sql<string | null>`null`,
            kg: issues.attaKg, cash: issues.cashPaid,
          })
          .from(issues)
          .leftJoin(customers, eq(customers.id, issues.customerId))
          .where(within(issues, pattern ? or(ilike(issues.receiptNo, pattern), ilike(customers.name, pattern)) : undefined))
          .orderBy(desc(issues.createdAt), desc(issues.id))
          .limit(LOG_LIMIT)
      : none,
    wanted('withdrawals')
      ? db
          .select({
            id: withdrawals.id, receiptNo: withdrawals.receiptNo, status: withdrawals.status, createdAt: withdrawals.createdAt,
            customerId: withdrawals.customerId, name: customers.name, label: sql<string | null>`null`,
            kg: withdrawals.kg, cash: sql<string>`0`,
          })
          .from(withdrawals)
          .leftJoin(customers, eq(customers.id, withdrawals.customerId))
          .where(within(withdrawals, pattern ? or(ilike(withdrawals.receiptNo, pattern), ilike(customers.name, pattern)) : undefined))
          .orderBy(desc(withdrawals.createdAt), desc(withdrawals.id))
          .limit(LOG_LIMIT)
      : none,
    wanted('pisai')
      ? db
          .select({
            id: pisaiJobs.id, receiptNo: pisaiJobs.receiptNo, status: pisaiJobs.status, createdAt: pisaiJobs.createdAt,
            customerId: pisaiJobs.customerId, name: customers.name, label: pisaiJobs.customerLabel,
            kg: pisaiJobs.netKg, cash: pisaiJobs.fee, fromWallet: pisaiJobs.fromWallet,
          })
          .from(pisaiJobs)
          .leftJoin(customers, eq(customers.id, pisaiJobs.customerId))
          .where(
            within(
              pisaiJobs,
              pattern ? or(ilike(pisaiJobs.receiptNo, pattern), ilike(customers.name, pattern), ilike(pisaiJobs.customerLabel, pattern)) : undefined,
            ),
          )
          .orderBy(desc(pisaiJobs.createdAt), desc(pisaiJobs.id))
          .limit(LOG_LIMIT)
      : none,
  ]);

  const rows = [
    ...dep.map((r) => ({ kind: 'deposits' as const, fromWallet: false, ...r })),
    ...iss.map((r) => ({ kind: 'issues' as const, fromWallet: false, ...r })),
    ...ret.map((r) => ({ kind: 'withdrawals' as const, fromWallet: false, ...r })),
    ...pis.map((r) => ({ kind: 'pisai' as const, ...r })),
  ]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id - a.id)
    .slice(0, LOG_LIMIT)
    .map(({ createdAt, name, label, ...r }) => ({
      ...r,
      date: shopToday(createdAt),
      createdAt,
      name: name ?? label,
    }));
  return { rows, limit: LOG_LIMIT, truncated: rows.length === LOG_LIMIT };
}
