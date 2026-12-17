import { and, asc, eq, ilike, isNotNull, isNull, or } from 'drizzle-orm';
import { db } from '../db';
import { customers, deposits, issues, ledgerEntries, pisaiJobs, withdrawals } from '../db/schema';
import { HttpError, SHOP_ID } from '../http';
import { audit, type Tx } from './audit';

export interface CustomerInput {
  name: string;
  phone?: string | null;
  address?: string | null;
  notes?: string | null;
}

const byId = (id: number) => and(eq(customers.id, id), eq(customers.shopId, SHOP_ID));
const notFound = () => new HttpError(404, 'CUSTOMER_NOT_FOUND', 'Customer not found');

export async function listCustomers(q: string, archived: boolean) {
  const pattern = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
  return db
    .select()
    .from(customers)
    .where(
      and(
        eq(customers.shopId, SHOP_ID),
        archived ? isNotNull(customers.archivedAt) : isNull(customers.archivedAt),
        q ? or(ilike(customers.name, pattern), ilike(customers.phone, pattern)) : undefined,
      ),
    )
    .orderBy(asc(customers.name), asc(customers.id));
}

export async function getCustomer(id: number) {
  const [row] = await db.select().from(customers).where(byId(id));
  if (!row) throw notFound();
  return row;
}

async function lockCustomer(tx: Tx, id: number) {
  const [row] = await tx.select().from(customers).where(byId(id)).for('update');
  if (!row) throw notFound();
  return row;
}

export async function createCustomer(input: CustomerInput) {
  return db.transaction(async (tx) => {
    const [row] = await tx.insert(customers).values({ ...input, shopId: SHOP_ID }).returning();
    await audit(tx, 'create', 'customers', row!.id, { new: row });
    return row!;
  });
}

async function change(id: number, action: string, values: Partial<typeof customers.$inferInsert>) {
  return db.transaction(async (tx) => {
    const old = await lockCustomer(tx, id);
    const [row] = await tx.update(customers).set(values).where(byId(id)).returning();
    await audit(tx, action, 'customers', id, { old, new: row });
    return row!;
  });
}

export const updateCustomer = (id: number, input: Partial<CustomerInput>) => change(id, 'update', input);
export const setArchived = (id: number, archived: boolean) =>
  change(id, archived ? 'archive' : 'unarchive', { archivedAt: archived ? new Date() : null });

/** Business rule 12: only a customer without any entry can be deleted. */
export async function deleteCustomer(id: number): Promise<void> {
  await db.transaction(async (tx) => {
    const old = await lockCustomer(tx, id);
    for (const table of [deposits, issues, withdrawals, pisaiJobs, ledgerEntries]) {
      const used = await tx.select({ id: table.id }).from(table).where(eq(table.customerId, id)).limit(1);
      if (used.length > 0) {
        throw new HttpError(409, 'CUSTOMER_HAS_ENTRIES', 'This customer has entries; archive instead');
      }
    }
    await tx.delete(customers).where(byId(id));
    await audit(tx, 'delete', 'customers', id, { old });
  });
}
