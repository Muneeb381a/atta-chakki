import { D, wastagePct, type Dec } from '@chakki/calc';
import { and, asc, desc, eq, gte, lt, sql } from 'drizzle-orm';
import { db } from '../db';
import { auditLogs, cashEntries, customers, dayClosings, deposits, issues, pisaiJobs, withdrawals } from '../db/schema';
import { HttpError, SHOP_ID } from '../http';
import { audit } from './audit';
import { shopToday } from './dates';

// Pakistan is UTC+5 with no daylight saving.
const dayStart = (date: string) => new Date(`${date}T00:00:00+05:00`);
const dayEnd = (date: string) => new Date(dayStart(date).getTime() + 24 * 60 * 60 * 1000);

const sum = (values: string[]): Dec => values.reduce((total, v) => total.plus(v), new D(0));
const kg = (values: string[]) => sum(values).toFixed(3);

export async function heldWheatKg(): Promise<string> {
  const [row] = await db
    .select({ kg: sql<string>`coalesce(sum(${customers.walletKg}), 0)` })
    .from(customers)
    .where(eq(customers.shopId, SHOP_ID));
  return new D(row!.kg).toFixed(3);
}

/** Totals of the active entries dated on one shop day, and the cash that moved that day. */
export async function daySummary(date: string) {
  const onDay = (table: typeof deposits) =>
    and(
      eq(table.shopId, SHOP_ID),
      eq(table.status, 'active'),
      gte(table.createdAt, dayStart(date)),
      lt(table.createdAt, dayEnd(date)),
    );
  // The four entry tables share the columns used by onDay.
  const rows = async <T>(table: unknown) =>
    (await db.select().from(table as typeof deposits).where(onDay(table as typeof deposits))) as T[];

  const [dep, iss, ret, pis, cash] = await Promise.all([
    rows<typeof deposits.$inferSelect>(deposits),
    rows<typeof issues.$inferSelect>(issues),
    rows<typeof withdrawals.$inferSelect>(withdrawals),
    rows<typeof pisaiJobs.$inferSelect>(pisaiJobs),
    db.select().from(cashEntries).where(and(eq(cashEntries.shopId, SHOP_ID), eq(cashEntries.entryDate, date))),
  ]);
  const cashOf = (source: string) => sum(cash.filter((c) => c.source === source).map((c) => c.amount)).toFixed(2);

  return {
    date,
    depositsKg: kg(dep.map((d) => d.netKg)),
    attaKg: kg(iss.map((i) => i.attaKg)),
    returnedKg: kg(ret.map((r) => r.kg)),
    pisaiKg: kg(pis.map((p) => p.netKg)),
    kachraKg: kg([...dep, ...pis].map((e) => e.kachraKg)),
    cash: sum(cash.map((c) => c.amount)).toFixed(2),
    cashBySource: {
      safai_fee: cashOf('safai_fee'),
      issue_cash: cashOf('issue_cash'),
      pisai: cashOf('pisai'),
      void: cashOf('void'),
    },
    entries: dep.length + iss.length + ret.length + pis.length,
  };
}

export type DayTotals = Awaited<ReturnType<typeof daySummary>>;

export async function dayReport(date: string = shopToday()) {
  const [closing] = await db
    .select()
    .from(dayClosings)
    .where(and(eq(dayClosings.shopId, SHOP_ID), eq(dayClosings.entryDate, date)));
  return {
    totals: await daySummary(date),
    // What the day looked like when it was closed; later changes show up against it.
    closed: closing ? { closedAt: closing.closedAt, totals: closing.totals as DayTotals } : null,
  };
}

export async function closeDay(date: string) {
  if (date > shopToday()) throw new HttpError(400, 'FUTURE_DATE', 'A future day cannot be closed');
  const totals = await daySummary(date);
  await db.transaction(async (tx) => {
    const added = await tx
      .insert(dayClosings)
      .values({ shopId: SHOP_ID, entryDate: date, totals })
      .onConflictDoNothing()
      .returning();
    if (added.length === 0) throw new HttpError(409, 'ALREADY_CLOSED', 'This day is already closed');
    await audit(tx, 'close-day', 'day_closings', null, { new: totals });
  });
  return dayReport(date);
}

/** Wheat the mill is holding, customer by customer. */
export async function wheatBalances() {
  const rows = await db
    .select({ id: customers.id, name: customers.name, phone: customers.phone, walletKg: customers.walletKg })
    .from(customers)
    .where(and(eq(customers.shopId, SHOP_ID), sql`${customers.walletKg} > 0`))
    .orderBy(desc(customers.walletKg), asc(customers.name));
  return { totalKg: kg(rows.map((r) => r.walletKg)), customers: rows };
}

/** Kachra share of unclean wheat (deposits and walk-in jobs), per customer and per month. */
export async function wastageReport(from?: string, to?: string) {
  const result = await db.execute<{ customer_id: number | null; name: string | null; month: string; gross: string; kachra: string }>(sql`
    select e.customer_id, c.name,
           to_char(e.created_at at time zone 'Asia/Karachi', 'YYYY-MM') as month,
           sum(e.gross_kg) as gross, sum(e.kachra_kg) as kachra
    from (
      select customer_id, created_at, gross_kg, kachra_kg from deposits
        where shop_id = ${SHOP_ID} and status = 'active' and grade = 'ghair_saaf'
      union all
      select customer_id, created_at, gross_kg, kachra_kg from pisai_jobs
        where shop_id = ${SHOP_ID} and status = 'active' and grade = 'ghair_saaf'
    ) e
    left join customers c on c.id = e.customer_id
    where e.created_at >= ${from ? dayStart(from).toISOString() : '-infinity'}::timestamptz
      and e.created_at < ${to ? dayEnd(to).toISOString() : 'infinity'}::timestamptz
    group by e.customer_id, c.name, month`);

  const group = <K>(key: (r: (typeof result.rows)[number]) => K) => {
    const map = new Map<K, { gross: Dec; kachra: Dec; name: string | null; key: K }>();
    for (const row of result.rows) {
      const found = map.get(key(row)) ?? { gross: new D(0), kachra: new D(0), name: row.name, key: key(row) };
      found.gross = found.gross.plus(row.gross);
      found.kachra = found.kachra.plus(row.kachra);
      map.set(key(row), found);
    }
    return [...map.values()];
  };
  const figures = (g: { gross: Dec; kachra: Dec }) => ({
    grossKg: g.gross.toFixed(3),
    kachraKg: g.kachra.toFixed(3),
    pct: wastagePct(g.gross.toFixed(3), g.kachra.toFixed(3)).toFixed(2),
  });

  return {
    months: group((r) => r.month)
      .sort((a, b) => b.key.localeCompare(a.key))
      .map((g) => ({ month: g.key, ...figures(g) })),
    customers: group((r) => r.customer_id)
      .map((g) => ({ customerId: g.key, name: g.name, ...figures(g) }))
      .sort((a, b) => Number(b.pct) - Number(a.pct)),
  };
}

/** The Owner's physical count against what the wallets say. Kept in the append-only audit log. */
export async function recordStockCheck(countedKg: string, note?: string) {
  const expectedKg = await heldWheatKg();
  const values = {
    countedKg: new D(countedKg).toFixed(3),
    expectedKg,
    differenceKg: new D(countedKg).minus(expectedKg).toFixed(3),
  };
  await db.transaction((tx) => audit(tx, 'stock-check', 'stock', null, { new: values, reason: note }));
  return values;
}

export async function stockChecks() {
  const rows = await db
    .select()
    .from(auditLogs)
    .where(and(eq(auditLogs.shopId, SHOP_ID), eq(auditLogs.action, 'stock-check')))
    .orderBy(desc(auditLogs.id))
    .limit(50);
  return {
    expectedKg: await heldWheatKg(),
    history: rows.map((r) => ({
      id: r.id,
      createdAt: r.createdAt,
      note: r.reason,
      ...(r.newJson as { countedKg: string; expectedKg: string; differenceKg: string }),
    })),
  };
}

export async function auditTrail(table: string | undefined, before: number | undefined) {
  return db
    .select()
    .from(auditLogs)
    .where(
      and(
        eq(auditLogs.shopId, SHOP_ID),
        table ? eq(auditLogs.tableName, table) : undefined,
        before ? lt(auditLogs.id, before) : undefined,
      ),
    )
    .orderBy(desc(auditLogs.id))
    .limit(50);
}
