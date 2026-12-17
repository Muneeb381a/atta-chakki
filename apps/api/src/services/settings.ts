import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db';
import { settings } from '../db/schema';
import { SHOP_ID } from '../http';
import { audit, type Tx } from './audit';

export const settingsSchema = z.strictObject({
  shop_name: z.string().trim().max(100),
  shop_phone: z.string().trim().max(40),
  /** Weight the godown can hold, in kg; empty until the Owner enters it. */
  storage_capacity_kg: z.string().regex(/^(\d{1,8}(\.\d{1,3})?)?$/, 'Enter a weight'),
  receipt_footer_en: z.string().trim().max(300),
  receipt_footer_ur: z.string().trim().max(300),
  wastage_warn_pct: z.number().min(0).max(100),
  pisai_fee_basis: z.enum(['net', 'gross']),
  show_man: z.boolean(),
  idle_lock_minutes: z.number().int().min(1).max(240),
  receipt_width_mm: z.union([z.literal(58), z.literal(80)]),
});
export type Settings = z.infer<typeof settingsSchema>;

const DEFAULTS: Settings = {
  shop_name: 'Atta Chakki',
  shop_phone: '',
  storage_capacity_kg: '',
  receipt_footer_en: 'Thank you',
  receipt_footer_ur: 'شکریہ',
  wastage_warn_pct: 8,
  pisai_fee_basis: 'net',
  show_man: true,
  idle_lock_minutes: 5,
  receipt_width_mm: 80,
};

// Kept as one JSON object, so a phone number is never re-read as a JSON number.
const where = and(eq(settings.shopId, SHOP_ID), eq(settings.key, 'app'));

export async function getSettings(from: Tx | typeof db = db): Promise<Settings> {
  const [row] = await from.select().from(settings).where(where);
  return { ...DEFAULTS, ...(row?.value as Partial<Settings> | undefined) };
}

export async function updateSettings(values: Partial<Settings>): Promise<Settings> {
  return db.transaction(async (tx) => {
    const old = await getSettings(tx);
    const next = { ...old, ...values };
    await tx
      .insert(settings)
      .values({ shopId: SHOP_ID, key: 'app', value: next })
      .onConflictDoUpdate({ target: [settings.shopId, settings.key], set: { value: next } });
    await audit(tx, 'update', 'settings', null, { old, new: next });
    return next;
  });
}
