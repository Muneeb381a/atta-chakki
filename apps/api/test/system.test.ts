import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../src/app';
import { db, pool } from '../src/db';
import { customers } from '../src/db/schema';
import { walletMismatches } from '../src/services/maintenance';
import { resetDb } from './reset';

const owner = request.agent(app);
const post = (url: string, body: object = {}) => owner.post(url).send(body);
const receipt = async (url: string) => (await owner.get(url)).text;
const balanceOn = (html: string) => /بقایا گندم<\/span><\/td><td>([^<]+)/.exec(html)?.[1];
let customerId: number;

beforeAll(async () => {
  await resetDb();
  await post('/auth/setup', { username: 'owner', password: 'secret-pass-1', pin: '4321' });
  await post('/rates', { rates: { wheat: '100', atta: '110', safai_fee: '2', pisai_saaf: '8', pisai_ghair_saaf: '10' } });
  customerId = (await post('/customers', { name: '<b>Aslam</b>' })).body.id;
});
afterAll(() => pool.end());

describe('receipts', () => {
  it('shows snapshot values, escapes names, and reprints identically', async () => {
    const made = await post('/deposits', { customerId, grossKg: '100', grade: 'ghair_saaf', kachraKg: '4', safaiFeeMode: 'wallet' });
    const url = `/receipts/deposits/${made.body.entry.id}`;
    const first = await receipt(url);
    expect(first).toContain('&#60;b&#62;Aslam');
    expect(first).not.toContain('<b>Aslam');
    expect(balanceOn(first)).toBe('94.080 kg');
    await post('/issues', { customerId, attaKg: '10' });
    await post('/rates', { rates: { wheat: '150' } });
    expect(await receipt(url)).toBe(first);
  });

  it('shows the right balance on a corrected entry and marks the old one cancelled', async () => {
    const made = await post('/deposits', { customerId, grossKg: '50', grade: 'saaf' });
    const fixed = await post(`/deposits/${made.body.entry.id}/correct`, { reason: 'typo', customerId, grossKg: '40', grade: 'saaf' });
    expect(balanceOn(await receipt(`/receipts/deposits/${fixed.body.entry.id}`))).toBe(`${fixed.body.walletKg} kg`);
    expect(await receipt(`/receipts/deposits/${made.body.entry.id}`)).toContain('CANCELLED');
  });

  it('prints a walk-in receipt and needs login', async () => {
    const made = await post('/pisai', { grossKg: '40', grade: 'saaf' });
    const html = await receipt(`/receipts/pisai/${made.body.entry.id}`);
    expect(html).toContain('Rs 320');
    expect(balanceOn(html)).toBeUndefined();
    expect((await request(app).get(`/receipts/pisai/${made.body.entry.id}`)).status).toBe(401);
  });
});

describe('cash register', () => {
  it('lists today and totals voids as negative', async () => {
    const before = Number((await owner.get('/cash/today')).body.total);
    const made = await post('/pisai', { grossKg: '10', grade: 'saaf' });
    await post(`/pisai/${made.body.entry.id}/void`);
    const res = (await owner.get('/cash/today')).body;
    expect(Number(res.total)).toBe(before);
    expect(res.entries.at(-1)).toMatchObject({ source: 'void', amount: '-80.00', receiptNo: made.body.entry.receiptNo });
  });
});

describe('settings', () => {
  it('keeps text as text, and gross basis changes the walk-in fee', async () => {
    const saved = await owner.put('/settings').send({ shop_phone: '3001234567', pisai_fee_basis: 'gross' });
    expect(saved.body.shop_phone).toBe('3001234567');
    expect((await owner.get('/settings')).body).toMatchObject({ shop_phone: '3001234567', idle_lock_minutes: 5 });
    const made = await post('/pisai', { grossKg: '40', grade: 'ghair_saaf', kachraKg: '1.5' });
    expect(made.body.cashDue).toBe('400.00');
    expect((await owner.put('/settings').send({ idle_lock_minutes: 0 })).status).toBe(400);
  });
});

describe('wallet check', () => {
  it('finds a cached balance that differs from the ledger', async () => {
    expect(await walletMismatches()).toEqual([]);
    await db.update(customers).set({ walletKg: '1' }).where(eq(customers.id, customerId));
    expect(await walletMismatches()).toHaveLength(1);
  });
});

describe('changing the password', () => {
  it('needs the current one and ends other sessions', async () => {
    const other = request.agent(app);
    await other.post('/auth/login').send({ username: 'owner', password: 'secret-pass-1' });
    expect((await post('/auth/change', { currentPassword: 'wrong', newPin: '9999' })).status).toBe(401);
    expect((await post('/auth/change', { currentPassword: 'secret-pass-1', newPassword: 'secret-pass-2' })).status).toBe(200);
    expect((await other.get('/customers')).status).toBe(401);
    expect((await owner.get('/customers')).status).toBe(200);
  });
});
