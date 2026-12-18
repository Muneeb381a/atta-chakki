import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../src/app';
import { pool } from '../src/db';
import { shopToday } from '../src/services/dates';
import { resetDb } from './reset';

const owner = request.agent(app);
const post = (url: string, body: object = {}) => owner.post(url).send(body);
const get = async (url: string) => (await owner.get(url)).body;
let aslam: number;
let deposit: number;

beforeAll(async () => {
  await resetDb();
  await post('/auth/setup', { username: 'owner', password: 'secret-pass-1', pin: '4321' });
  await post('/rates', { rates: { wheat: '100', atta: '110', safai_fee: '2', pisai_saaf: '8', pisai_ghair_saaf: '10' } });
  aslam = (await post('/customers', { name: 'Aslam', phone: '0300 1234567' })).body.id;
  deposit = (await post('/deposits', { customerId: aslam, grossKg: '100', grade: 'ghair_saaf', kachraKg: '4', safaiFeeMode: 'cash' }))
    .body.entry.id;
  await post('/deposits', { customerId: aslam, grossKg: '50', grade: 'saaf' });
  await post('/issues', { customerId: aslam, attaKg: '20' });
  await post('/withdrawals', { customerId: aslam, kg: '4' });
  await post('/pisai', { grossKg: '40', grade: 'ghair_saaf', kachraKg: '10' });
});
afterAll(() => pool.end());

describe('entry log', () => {
  it('lists every kind, newest first, with weight and cash', async () => {
    const res = await get('/entry-log');
    expect(res.truncated).toBe(false);
    expect(res.rows).toHaveLength(5);
    expect(res.rows.map((r: { kind: string }) => r.kind).sort()).toEqual(['deposits', 'deposits', 'issues', 'pisai', 'withdrawals']);
    expect(res.rows.find((r: { kind: string }) => r.kind === 'pisai')).toMatchObject({ kg: '30.000', cash: '300.00', name: null, date: shopToday() });
    expect(res.rows.find((r: { receiptNo: string }) => r.receiptNo === 'J-0001')).toMatchObject({ kind: 'deposits', name: 'Aslam', kg: '96.000', cash: '192.00' });
  });

  it('filters by kind, name or receipt, and by date', async () => {
    expect((await get('/entry-log?kind=issues')).rows).toHaveLength(1);
    expect((await get('/entry-log?q=aslam')).rows).toHaveLength(4);
    expect((await get('/entry-log?q=J-0002')).rows).toMatchObject([{ kind: 'deposits', kg: '50.000' }]);
    expect((await get('/entry-log?to=2020-01-01')).rows).toEqual([]);
    expect((await get(`/entry-log?from=${shopToday()}&to=${shopToday()}`)).rows).toHaveLength(5);
  });

  it('tells the cash register which entry each line belongs to', async () => {
    const entries = (await get('/cash/today')).entries;
    expect(entries.length).toBeGreaterThan(0);
    expect(entries[0]).toMatchObject({ refTable: 'deposits', status: 'active', receiptNo: 'J-0001' });
  });
});

describe('search', () => {
  it('finds customers by name or phone digits and entries by receipt number', async () => {
    expect((await get('/search?q=asl')).customers).toMatchObject([{ id: aslam, name: 'Aslam' }]);
    expect((await get('/search?q=03001234567')).customers).toMatchObject([{ id: aslam }]);
    expect((await get('/search?q=J-0001')).receipts).toMatchObject([{ kind: 'deposits', receiptNo: 'J-0001', name: 'Aslam', date: shopToday() }]);
    expect(await get('/search?q=%25')).toEqual({ customers: [], receipts: [] });
  });

  it('needs a login', async () => {
    expect((await request(app).get('/search?q=a')).status).toBe(401);
  });
});

describe('reports', () => {
  it('totals the day', async () => {
    const res = await get('/reports/daily');
    expect(res.closed).toBeNull();
    expect(res.totals).toMatchObject({
      depositsKg: '146.000', attaKg: '20.000', returnedKg: '4.000', pisaiKg: '30.000',
      kachraKg: '14.000', cash: '652.00', entries: 5,
    });
    expect(res.totals.cashBySource).toMatchObject({ safai_fee: '192.00', pisai: '300.00', issue_cash: '160.00' });
    expect((await get('/reports/daily?date=2020-01-01')).totals.entries).toBe(0);
  });

  it('lists who owns the wheat in the mill', async () => {
    const res = await get('/reports/wheat-balances');
    expect(res.totalKg).toBe('122.000');
    expect(res.customers).toMatchObject([{ name: 'Aslam', walletKg: '122.000' }]);
  });

  it('computes wastage on unclean wheat only', async () => {
    const res = await get('/reports/wastage');
    expect(res.months).toMatchObject([{ month: shopToday().slice(0, 7), grossKg: '140.000', kachraKg: '14.000', pct: '10.00' }]);
    expect(res.customers.map((c: { name: string | null; pct: string }) => [c.name, c.pct])).toEqual([[null, '25.00'], ['Aslam', '4.00']]);
    expect((await get('/reports/wastage?to=2020-01-01')).months).toEqual([]);
  });

  it('records a stock count against the wallets', async () => {
    const res = await post('/reports/stock-check', { countedKg: '120.5', note: 'evening count' });
    expect(res.body).toEqual({ countedKg: '120.500', expectedKg: '122.000', differenceKg: '-1.500' });
    const list = await get('/reports/stock-check');
    expect(list.history[0]).toMatchObject({ differenceKg: '-1.500', note: 'evening count' });
    expect((await post('/reports/stock-check', { countedKg: '-1' })).status).toBe(400);
  });
});

describe('day closing', () => {
  it('closes once, keeps the snapshot and then needs a reason to change', async () => {
    const today = shopToday();
    expect((await post('/days/2999-01-01/close')).status).toBe(400);
    expect((await post(`/days/${today}/close`)).status).toBe(201);
    expect((await post(`/days/${today}/close`)).body.error).toBe('ALREADY_CLOSED');

    expect((await post(`/deposits/${deposit}/void`)).body.error).toBe('REASON_REQUIRED');
    expect((await post(`/deposits/${deposit}/void`, { reason: 'wrong customer' })).status).toBe(200);
    const res = await get('/reports/daily');
    expect(res.closed.totals.depositsKg).toBe('146.000');
    expect(res.totals.depositsKg).toBe('50.000');
  });
});

describe('audit trail and WhatsApp text', () => {
  it('lists changes newest first, filtered and paged, without secrets', async () => {
    const all = await get('/audit');
    expect(all[0].action).toBe('void');
    expect(all[0].reason).toBe('wrong customer');
    expect(JSON.stringify(all)).not.toMatch(/argon2|secret-pass/);
    const only = await get('/audit?table=customers');
    expect(only).toHaveLength(1);
    expect(await get(`/audit?before=${only[0].id}`)).not.toContainEqual(expect.objectContaining({ id: only[0].id }));
  });

  it('gives the receipt as text with the customer phone', async () => {
    const res = await get(`/receipts/deposits/${deposit}/text`);
    expect(res.phone).toBe('0300 1234567');
    expect(res.text).toContain('Aslam');
    expect(res.text).toContain('CANCELLED');
    expect(res.text).toContain('96.000 kg');
    expect((await request(app).get(`/receipts/deposits/${deposit}/text`)).status).toBe(401);
  });
});
