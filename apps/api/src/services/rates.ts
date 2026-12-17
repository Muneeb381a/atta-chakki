import { and, desc, eq, lte } from 'drizzle-orm';
import { db } from '../db';
import { rateKind, rates } from '../db/schema';
import { HttpError, SHOP_ID } from '../http';
import { audit, type Tx } from './audit';
import { shopToday } from './dates';

export type RateKind = (typeof rateKind.enumValues)[number];

/** Latest rate per kind with effective_from <= date. */
export async function ratesOn(
  date: string = shopToday(),
  from: Tx | typeof db = db,
): Promise<Partial<Record<RateKind, string>>> {
  const rows = await from
    .selectDistinctOn([rates.kind], { kind: rates.kind, rate: rates.rate })
    .from(rates)
    .where(and(eq(rates.shopId, SHOP_ID), lte(rates.effectiveFrom, date)))
    .orderBy(rates.kind, desc(rates.effectiveFrom));
  return Object.fromEntries(rows.map((r) => [r.kind, r.rate]));
}

/** For entry services: fails with a clear message when a needed rate is not set. */
export async function requireRates<K extends RateKind>(
  kinds: K[],
  from?: Tx,
  /** For corrections: the original entry's date and rate snapshot. */
  original?: { date: string; snapshot: Partial<Record<RateKind, string>> },
): Promise<Record<K, string>> {
  const current = { ...(await ratesOn(original?.date ?? shopToday(), from)), ...original?.snapshot };
  const missing = kinds.filter((k) => current[k] === undefined);
  if (missing.length > 0) {
    throw new HttpError(409, 'RATE_MISSING', `Set today's rate first: ${missing.join(', ')}`, { missing });
  }
  return current as Record<K, string>;
}

export async function rateHistory() {
  return db.select().from(rates).where(eq(rates.shopId, SHOP_ID)).orderBy(desc(rates.effectiveFrom), rates.kind);
}

/** A second change on the same date replaces that date's rate; the old value stays in audit_logs. */
export async function setRates(values: Partial<Record<RateKind, string>>, effectiveFrom: string) {
  await db.transaction(async (tx) => {
    for (const [kind, rate] of Object.entries(values) as [RateKind, string][]) {
      const same = and(eq(rates.shopId, SHOP_ID), eq(rates.kind, kind), eq(rates.effectiveFrom, effectiveFrom));
      const [old] = await tx.select().from(rates).where(same).for('update');
      const [row] = await tx
        .insert(rates)
        .values({ shopId: SHOP_ID, kind, rate, effectiveFrom })
        .onConflictDoUpdate({ target: [rates.shopId, rates.kind, rates.effectiveFrom], set: { rate } })
        .returning();
      await audit(tx, old ? 'update' : 'create', 'rates', row!.id, { old, new: row });
    }
  });
}
