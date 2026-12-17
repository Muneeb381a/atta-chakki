import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../src/app';
import { db, pool } from '../src/db';
import { auditLogs, ledgerEntries, rates } from '../src/db/schema';
import { shopToday } from '../src/services/dates';
import { resetDb } from './reset';

const owner = request.agent(app);
const account = { username: 'owner', password: 'secret-pass-1', pin: '4321' };

beforeAll(resetDb);
afterAll(() => pool.end());

describe('auth', () => {
  it('blocks everything before login', async () => {
    expect((await request(app).get('/customers')).status).toBe(401);
    expect((await request(app).get('/rates/current')).status).toBe(401);
    expect((await request(app).get('/auth/status')).body).toEqual({
      needsSetup: true, setupKeyRequired: false, user: null, locked: false,
    });
  });

  it('sets up the owner exactly once', async () => {
    const res = await owner.post('/auth/setup').send(account);
    expect(res.status).toBe(201);
    expect(res.headers['set-cookie']![0]).toMatch(/HttpOnly; SameSite=Strict/);
    expect((await request(app).post('/auth/setup').send({ ...account, username: 'other' })).status).toBe(409);
  });

  it('rejects a wrong password and accepts the right one', async () => {
    expect((await request(app).post('/auth/login').send({ username: 'owner', password: 'nope' })).status).toBe(401);
    expect((await owner.post('/auth/login').send({ username: 'Owner', password: account.password })).status).toBe(200);
  });

  it('locks until the right PIN is entered', async () => {
    await owner.post('/auth/lock');
    expect((await owner.get('/customers')).status).toBe(423);
    expect((await owner.post('/auth/unlock').send({ pin: '0000' })).status).toBe(403);
    expect((await owner.post('/auth/unlock').send({ pin: account.pin })).status).toBe(200);
    expect((await owner.get('/customers')).status).toBe(200);
  });

  it('ends the session after 5 wrong PINs', async () => {
    const other = request.agent(app);
    await other.post('/auth/login').send({ username: 'owner', password: account.password });
    await other.post('/auth/lock');
    for (let i = 0; i < 4; i++) expect((await other.post('/auth/unlock').send({ pin: '0000' })).status).toBe(403);
    expect((await other.post('/auth/unlock').send({ pin: '0000' })).status).toBe(401);
    expect((await other.post('/auth/unlock').send({ pin: account.pin })).status).toBe(401);
  });

  it('blocks password guessing', async () => {
    const guess = () => request(app).post('/auth/login').send({ username: 'guess', password: 'x' });
    for (let i = 0; i < 5; i++) expect((await guess()).status).toBe(401);
    expect((await guess()).status).toBe(429);
  });
});

describe('customers', () => {
  beforeAll(async () => {
    await owner.post('/auth/login').send({ username: 'owner', password: account.password });
  });

  it('creates, searches, updates and audits', async () => {
    const made = await owner.post('/customers').send({ name: 'Aslam', phone: '0300 1234567', address: '' });
    expect(made.status).toBe(201);
    expect(made.body).toMatchObject({ name: 'Aslam', walletKg: '0.000', address: null });
    expect((await owner.get('/customers?q=asl')).body).toHaveLength(1);
    expect((await owner.get('/customers?q=1234')).body).toHaveLength(1);
    expect((await owner.get('/customers?q=%25')).body).toHaveLength(0);
    expect((await owner.patch(`/customers/${made.body.id}`).send({ notes: 'old customer' })).body.name).toBe('Aslam');
    const logs = await db.select().from(auditLogs).where(eq(auditLogs.tableName, 'customers'));
    expect(logs.map((l) => l.action)).toEqual(['create', 'update']);
  });

  it('does not let the client set the wallet', async () => {
    expect((await owner.post('/customers').send({ name: 'X', walletKg: '500' })).status).toBe(400);
    expect((await owner.post('/customers').send({ name: '  ' })).status).toBe(400);
  });

  it('deletes only a customer without entries, otherwise archives', async () => {
    const empty = (await owner.post('/customers').send({ name: 'Empty' })).body;
    expect((await owner.delete(`/customers/${empty.id}`)).status).toBe(204);
    expect((await owner.get(`/customers/${empty.id}`)).status).toBe(404);

    const used = (await owner.post('/customers').send({ name: 'Used' })).body;
    await db.insert(ledgerEntries).values({
      customerId: used.id, type: 'deposit', wheatKgDelta: '1', refTable: 'deposits', refId: 1,
    });
    expect((await owner.delete(`/customers/${used.id}`)).status).toBe(409);
    expect((await owner.post(`/customers/${used.id}/archive`)).status).toBe(200);
    expect((await owner.get('/customers?q=Used')).body).toHaveLength(0);
    expect((await owner.get('/customers?q=Used&archived=1')).body).toHaveLength(1);
  });
});

describe('rates', () => {
  it('reports missing rates, then returns the ones set', async () => {
    expect((await owner.get('/rates/current')).body.missing).toHaveLength(5);
    const res = await owner.post('/rates').send({ rates: { wheat: '100', atta: '110', safai_fee: '2' } });
    expect(res.status).toBe(201);
    expect(res.body.rates).toEqual({ wheat: '100.00', atta: '110.00', safai_fee: '2.00' });
    expect(res.body.missing).toEqual(['pisai_saaf', 'pisai_ghair_saaf']);
  });

  it('replaces a same-day rate and keeps the old value in the audit log', async () => {
    await owner.post('/rates').send({ rates: { wheat: '101.50' } });
    expect((await owner.get('/rates/current')).body.rates.wheat).toBe('101.50');
    const logs = await db.select().from(auditLogs).where(eq(auditLogs.tableName, 'rates'));
    expect(logs.find((l) => l.action === 'update')?.oldJson).toMatchObject({ rate: '100.00' });
  });

  it('ignores future rates until their date and uses the latest past one', async () => {
    await db.insert(rates).values({ kind: 'atta', rate: '90', effectiveFrom: '2020-01-01' });
    await owner.post('/rates').send({ effectiveFrom: '2999-01-01', rates: { atta: '500' } });
    expect((await owner.get('/rates/current')).body.rates.atta).toBe('110.00');
  });

  it('rejects past dates, zero wheat rate and numbers', async () => {
    expect((await owner.post('/rates').send({ effectiveFrom: '2020-01-01', rates: { wheat: '1' } })).status).toBe(400);
    expect((await owner.post('/rates').send({ rates: { wheat: '0' } })).status).toBe(400);
    expect((await owner.post('/rates').send({ rates: { wheat: 100 } })).status).toBe(400);
    expect((await owner.post('/rates').send({ rates: {} })).status).toBe(400);
  });

  it('uses the Karachi date', () => {
    expect(shopToday(new Date('2026-12-16T19:30:00Z'))).toBe('2026-12-17');
  });
});
