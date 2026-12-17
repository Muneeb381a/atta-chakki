import type { db } from '../db';
import { auditLogs } from '../db/schema';
import { SHOP_ID } from '../http';

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function audit(
  tx: Tx,
  action: string,
  tableName: string,
  recordId: number | null,
  values: { old?: unknown; new?: unknown; reason?: string } = {},
): Promise<void> {
  await tx.insert(auditLogs).values({
    shopId: SHOP_ID, action, tableName, recordId,
    oldJson: values.old, newJson: values.new, reason: values.reason,
  });
}
