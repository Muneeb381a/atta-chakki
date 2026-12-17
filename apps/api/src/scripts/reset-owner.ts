// For a forgotten password or PIN. Run on the shop PC; see README.
import { hash } from '@node-rs/argon2';
import { db, pool } from '../db';
import { sessions, users } from '../db/schema';
import { audit } from '../services/audit';

const [password, pin] = process.argv.slice(2);
if (!password || password.length < 8 || !/^\d{4,6}$/.test(pin ?? '')) {
  console.error('Usage: reset-owner <new password, 8+ letters> <new PIN, 4-6 digits>');
  process.exit(1);
}
const passwordHash = await hash(password);
const pinHash = await hash(pin!);
await db.transaction(async (tx) => {
  const [user] = await tx.update(users).set({ passwordHash, pinHash }).returning();
  if (!user) throw new Error('No owner account yet: open the app and create one');
  await tx.delete(sessions);
  await audit(tx, 'reset-password', 'users', user.id);
  console.log(`Password and PIN changed for "${user.username}"`);
});
await pool.end();
