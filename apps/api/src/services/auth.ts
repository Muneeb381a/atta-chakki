import { hash, verify } from '@node-rs/argon2';
import { eq, lt, sql } from 'drizzle-orm';
import type { Request, RequestHandler, Response } from 'express';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { db } from '../db';
import { loginAttempts, sessions, users } from '../db/schema';
import { env, hosted } from '../env';
import { HttpError, SHOP_ID } from '../http';
import { audit } from './audit';

const COOKIE = 'chakki_session';
const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_PIN_FAILS = 5;
const MAX_LOGIN_FAILS = 5;
const LOGIN_BLOCK_MS = 5 * 60 * 1000;

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

// The shop PC speaks plain HTTP on the LAN, so the cookie can only be marked Secure when hosted.
const cookieOptions = { httpOnly: true, sameSite: 'strict', path: '/', secure: hosted } as const;

export const setupKeyRequired = hosted || !!env.SETUP_KEY;

function checkSetupKey(given: string | undefined): void {
  if (!setupKeyRequired) return;
  const ok = !!env.SETUP_KEY && !!given && timingSafeEqual(Buffer.from(sha256(given)), Buffer.from(sha256(env.SETUP_KEY)));
  if (!ok) throw new HttpError(403, 'BAD_SETUP_KEY', 'Wrong setup key');
}

async function startSession(res: Response, userId: number): Promise<void> {
  const token = randomBytes(32).toString('base64url');
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  await db.insert(sessions).values({
    tokenHash: sha256(token), shopId: SHOP_ID, userId, expiresAt: new Date(Date.now() + SESSION_MS),
  });
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: SESSION_MS });
}

export async function findSession(req: Request) {
  const token: unknown = req.cookies?.[COOKIE];
  if (typeof token !== 'string') return null;
  const [row] = await db
    .select({ session: sessions, username: users.username, pinHash: users.pinHash })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.tokenHash, sha256(token)));
  return row && row.session.expiresAt > new Date() ? row : null;
}

export async function requireSession(req: Request) {
  const found = await findSession(req);
  if (!found) throw new HttpError(401, 'NOT_LOGGED_IN', 'Please log in');
  return found;
}

export const requireUnlocked: RequestHandler = async (req, _res, next) => {
  const { session } = await requireSession(req);
  if (session.locked) throw new HttpError(423, 'LOCKED', 'Screen is locked, enter the PIN');
  next();
};

export async function ownerExists(): Promise<boolean> {
  return (await db.select({ id: users.id }).from(users).limit(1)).length > 0;
}

/** First run only: creates the single Owner account. */
export async function setupOwner(
  res: Response,
  input: { username: string; password: string; pin: string; setupKey?: string },
) {
  checkSetupKey(input.setupKey);
  const passwordHash = await hash(input.password);
  const pinHash = await hash(input.pin);
  const userId = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('owner-setup'))`);
    if ((await tx.select({ id: users.id }).from(users).limit(1)).length > 0) {
      throw new HttpError(409, 'ALREADY_SET_UP', 'The owner account already exists');
    }
    const [user] = await tx
      .insert(users)
      .values({ shopId: SHOP_ID, username: input.username, passwordHash, pinHash })
      .returning({ id: users.id });
    await audit(tx, 'create', 'users', user!.id, { new: { username: input.username } });
    return user!.id;
  });
  await startSession(res, userId);
}

/** Password check with a limit on wrong guesses, shared by login and password change. */
async function checkPassword(username: string, password: string) {
  // Counted in the database, before the slow hash check: parallel guesses and several
  // server instances share one limit. A blocked guess does not extend the block.
  await db.delete(loginAttempts).where(lt(loginAttempts.until, sql`now()`));
  const next = sql`now() + make_interval(secs => ${LOGIN_BLOCK_MS / 1000})`;
  const [attempt] = await db
    .insert(loginAttempts)
    .values({ username, count: 1, until: next })
    .onConflictDoUpdate({
      target: loginAttempts.username,
      set: {
        count: sql`${loginAttempts.count} + 1`,
        until: sql`case when ${loginAttempts.count} >= ${MAX_LOGIN_FAILS} then ${loginAttempts.until} else ${next} end`,
      },
    })
    .returning({ count: loginAttempts.count });
  if (attempt!.count > MAX_LOGIN_FAILS) {
    throw new HttpError(429, 'TOO_MANY_ATTEMPTS', 'Too many wrong passwords, wait 5 minutes');
  }

  const [user] = await db.select().from(users).where(eq(users.username, username));
  if (!user || !(await verify(user.passwordHash, password))) {
    throw new HttpError(401, 'BAD_CREDENTIALS', 'Wrong username or password');
  }
  await db.delete(loginAttempts).where(eq(loginAttempts.username, username));
  return user;
}

export async function login(res: Response, username: string, password: string): Promise<void> {
  const user = await checkPassword(username, password);
  await startSession(res, user.id);
}

export async function changeCredentials(
  req: Request,
  res: Response,
  input: { currentPassword: string; newPassword?: string; newPin?: string },
): Promise<void> {
  const { session, username } = await requireSession(req);
  if (session.locked) throw new HttpError(423, 'LOCKED', 'Screen is locked, enter the PIN');
  const user = await checkPassword(username, input.currentPassword);
  const values = {
    ...(input.newPassword ? { passwordHash: await hash(input.newPassword) } : {}),
    ...(input.newPin ? { pinHash: await hash(input.newPin) } : {}),
  };
  await db.transaction(async (tx) => {
    await tx.update(users).set(values).where(eq(users.id, user.id));
    await tx.delete(sessions).where(eq(sessions.userId, user.id));
    await audit(tx, 'change-credentials', 'users', user.id);
  });
  await startSession(res, user.id);
}

export async function logout(req: Request, res: Response): Promise<void> {
  const found = await findSession(req);
  if (found) await db.delete(sessions).where(eq(sessions.tokenHash, found.session.tokenHash));
  res.clearCookie(COOKIE, cookieOptions);
}

export async function lock(req: Request): Promise<void> {
  const { session } = await requireSession(req);
  await db.update(sessions).set({ locked: true }).where(eq(sessions.tokenHash, session.tokenHash));
}

export async function unlock(req: Request, res: Response, pin: string): Promise<void> {
  const { session, pinHash } = await requireSession(req);
  const where = eq(sessions.tokenHash, session.tokenHash);
  const [counted] = await db
    .update(sessions)
    .set({ pinFails: sql`${sessions.pinFails} + 1` })
    .where(where)
    .returning({ fails: sessions.pinFails });
  const fails = counted?.fails ?? MAX_PIN_FAILS + 1;

  if (fails <= MAX_PIN_FAILS && pinHash && (await verify(pinHash, pin))) {
    await db.update(sessions).set({ locked: false, pinFails: 0 }).where(where);
    return;
  }
  if (fails >= MAX_PIN_FAILS) {
    await db.delete(sessions).where(where);
    res.clearCookie(COOKIE, cookieOptions);
    throw new HttpError(401, 'NOT_LOGGED_IN', 'Too many wrong PINs, log in with the password');
  }
  throw new HttpError(403, 'BAD_PIN', 'Wrong PIN');
}
