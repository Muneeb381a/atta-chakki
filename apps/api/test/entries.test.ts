import { eq, sql } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../src/app';
import { db, pool } from '../src/db';
import { auditLogs, cashEntries, dayClosings, deposits, issues, ledgerEntries } from '../src/db/schema';
import { shopToday } from '../src/services/dates';
import { resetDb } from './reset';

const owner = request.agent(app);
const post = (url: string, body: object = {}) => owner.post(url).send(body);
const setRates = async (values: Record<string, string>) =>
  expect((await post('/rates', { rates: values })).status).toBe(201);
const newCustomer = async (name: string): Promise<number> => (await post('/customers', { name })).body.id;
const walletOf = async (id: number): Promise<string> => (await owner.get(`/customers/${id}`)).body.walletKg;
const cashTotal = async (): Promise<string> =>
  (await db.select({ total: sql<string>`coalesce(sum(${cashEntries.amount}), 0)::numeric(12,2)` }).from(cashEntries))[0]!.total;

const day1 = { wheat: '100', atta: '110', safai_fee: '2', pisai_saaf: '8', pisai_ghair_saaf: '10' };
const day2 = { wheat: '105', atta: '115', pisai_saaf: '9' };

beforeAll(async () => {
  await resetDb();
  await post('/auth/setup', { username: 'owner', password: 'secret-pass-1', pin: '4321' });
});
afterAll(() => pool.end());

describe('missing rates', () => {
  it('blocks an entry with a clear message and saves nothing', async () => {
    const id = await newCustomer('No rates');
    const res = await post('/deposits', { customerId: id, grossKg: '10', grade: 'saaf' });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ error: 'RATE_MISSING', details: { missing: ['wheat'] } });
    expect(await db.select().from(deposits)).toHaveLength(0);
  });
});

describe('plan acceptance story through the API', () => {
  let id: number;
  let firstDeposit: number;

  it('row 1: unclean deposit, safai fee in cash', async () => {
    await setRates(day1);
    id = await newCustomer('Story');
    const res = await post('/deposits', {
      customerId: id, grossKg: '100', grade: 'ghair_saaf', kachraKg: '4', safaiFeeMode: 'cash',
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ walletKg: '96.000', cashDue: '192.00' });
    expect(res.body.entry.receiptNo).toMatch(/^J-\d{4}$/);
    firstDeposit = res.body.entry.id;
  });

  it('rows 2 and 3', async () => {
    const issue = await post('/issues', { customerId: id, attaKg: '20' });
    expect(issue.body).toMatchObject({ walletKg: '76.000', cashDue: '160.00' });
    expect(issue.body.entry).toMatchObject({ wheatUsedKg: '20.000', pisaiRate: '8.00', cashPaid: '160.00' });
    const res = await post('/deposits', { customerId: id, grossKg: '50', grade: 'saaf' });
    expect(res.body).toMatchObject({ walletKg: '126.000', cashDue: '0.00' });
  });

  it('rows 4 and 5 at the day 2 pisai rate; preview matches what gets saved', async () => {
    await setRates(day2);
    const first = await post('/issues', { customerId: id, attaKg: '80' });
    expect(first.body).toMatchObject({ walletKg: '46.000', cashDue: '720.00' });

    const preview = (await post('/issues/preview', { customerId: id, attaKg: '46' })).body;
    expect(preview).toMatchObject({ wheatUsedKg: '46.000', cashDue: '414.00', walletAfterKg: '0.000' });
    const tooMuch = await post('/issues', { customerId: id, attaKg: '50' });
    expect(tooMuch.status).toBe(409);
    expect(await walletOf(id)).toBe('46.000');

    const res = await post('/issues', { customerId: id, attaKg: '46' });
    expect(res.body).toMatchObject({ walletKg: '0.000', cashDue: '414.00' });
  });

  it('keeps the rate snapshot of old entries', async () => {
    const [deposit] = await db.select().from(deposits).where(eq(deposits.id, firstDeposit));
    expect(deposit).toMatchObject({ wheatRate: '100.00', safaiRate: '2.00', safaiFee: '192.00' });
    const saved = await db.select().from(issues).orderBy(issues.id);
    expect(saved.map((i) => i.pisaiRate)).toEqual(['8.00', '9.00', '9.00']);
  });

  it('statement shows the running balance', async () => {
    const res = await owner.get(`/customers/${id}/statement`);
    expect(res.body.rows.map((r: { balanceKg: string }) => r.balanceKg)).toEqual([
      '96.000', '76.000', '126.000', '46.000', '0.000',
    ]);
    const later = await owner.get(`/customers/${id}/statement?from=2999-01-01`);
    expect(later.body).toMatchObject({ openingKg: '0.000', rows: [] });
  });
});

describe('wallet rules', () => {
  beforeAll(() => setRates(day1));

  const deposit = (customerId: number, extra: object = {}) =>
    post('/deposits', { customerId, grossKg: '100', grade: 'ghair_saaf', kachraKg: '4', safaiFeeMode: 'wallet', ...extra });

  it('takes the safai fee from the wallet, and void gives back everything', async () => {
    const id = await newCustomer('Wallet fee');
    const before = await cashTotal();
    const made = await deposit(id);
    expect(made.body).toMatchObject({ walletKg: '94.080', cashDue: '0.00' });
    const voided = await post(`/deposits/${made.body.entry.id}/void`);
    expect(voided.body).toMatchObject({ walletKg: '0.000' });
    expect(voided.body.entry.status).toBe('void');
    expect((await post(`/deposits/${made.body.entry.id}/void`)).status).toBe(409);
    expect(await cashTotal()).toBe(before);
  });

  it('requires a fee mode for unclean wheat', async () => {
    const id = await newCustomer('No mode');
    const res = await deposit(id, { safaiFeeMode: undefined });
    expect(res.body.error).toBe('FEE_MODE_REQUIRED');
    expect(await walletOf(id)).toBe('0.000');
  });

  it('rejects a return larger than the balance', async () => {
    const id = await newCustomer('Return');
    await post('/deposits', { customerId: id, grossKg: '10', grade: 'saaf' });
    const res = await post('/withdrawals', { customerId: id, kg: '10.001' });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe('INSUFFICIENT_WALLET');
    expect((await post('/withdrawals', { customerId: id, kg: '10' })).body.walletKg).toBe('0.000');
  });

  it('refuses to void a deposit that was partly used, and changes nothing', async () => {
    const id = await newCustomer('Used deposit');
    const made = await deposit(id);
    await post('/withdrawals', { customerId: id, kg: '10' });
    const rows = (await db.select().from(ledgerEntries)).length;
    expect((await post(`/deposits/${made.body.entry.id}/void`)).status).toBe(409);
    expect(await db.select().from(ledgerEntries)).toHaveLength(rows);
    expect(await walletOf(id)).toBe('84.080');
  });

  it('voiding an atta issue restores the wheat and returns the cash', async () => {
    const id = await newCustomer('Void issue');
    await post('/deposits', { customerId: id, grossKg: '30', grade: 'saaf' });
    const before = await cashTotal();
    const made = await post('/issues', { customerId: id, attaKg: '20' });
    expect(made.body).toMatchObject({ walletKg: '10.000', cashDue: '160.00' });
    const voided = await post(`/issues/${made.body.entry.id}/void`, { reason: 'wrong weight' });
    expect(voided.body.walletKg).toBe('30.000');
    expect(await cashTotal()).toBe(before);
    const logs = await db.select().from(auditLogs).where(eq(auditLogs.action, 'void'));
    expect(logs.at(-1)?.reason).toBe('wrong weight');
  });

  it('never lets two requests at once overdraw the wallet', async () => {
    const id = await newCustomer('Parallel');
    await post('/deposits', { customerId: id, grossKg: '10', grade: 'saaf' });
    const results = await Promise.all([1, 2, 3].map(() => post('/withdrawals', { customerId: id, kg: '10' })));
    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    expect(await walletOf(id)).toBe('0.000');
  });

  it('blocks new entries for an archived customer', async () => {
    const id = await newCustomer('Archived');
    await post(`/customers/${id}/archive`);
    expect((await post('/deposits', { customerId: id, grossKg: '1', grade: 'saaf' })).body.error).toBe('CUSTOMER_ARCHIVED');
  });

  it('rejects numbers, zero, and kachra that is too high', async () => {
    const id = await newCustomer('Bad input');
    const base = { customerId: id, grade: 'ghair_saaf', safaiFeeMode: 'cash' };
    expect((await post('/deposits', { ...base, grossKg: 10 })).status).toBe(400);
    expect((await post('/deposits', { ...base, grossKg: '0' })).status).toBe(400);
    expect((await post('/deposits', { ...base, grossKg: '10', kachraKg: '10' })).body.error).toBe('KACHRA_TOO_HIGH');
    expect((await request(app).post('/deposits').send(base)).status).toBe(401);
  });
});

describe("grinding a customer's own wheat from the wallet", () => {
  let id: number;
  let job: number;

  it('takes the weight out of the wallet and charges the pisai fee in cash', async () => {
    id = await newCustomer('Own wheat');
    await post('/deposits', { customerId: id, grossKg: '100', grade: 'saaf' });
    const before = Number(await cashTotal());
    const res = await post('/pisai', { customerId: id, fromWallet: true, grossKg: '40', grade: 'saaf', attaOutKg: '38' });
    expect(res.status).toBe(201);
    // 40 kg x Rs 8, and the wallet is left with 60 kg.
    expect(res.body).toMatchObject({ cashDue: '320.00', walletKg: '60.000' });
    expect(res.body.entry).toMatchObject({ fromWallet: true, netKg: '40.000', fee: '320.00', customerId: id });
    expect(await walletOf(id)).toBe('60.000');
    expect(Number(await cashTotal()) - before).toBe(320);
    job = res.body.entry.id;
  });

  it('is always clean wheat, whatever the request says', async () => {
    const res = await post('/pisai', { customerId: id, fromWallet: true, grossKg: '10', grade: 'ghair_saaf', kachraKg: '5' });
    expect(res.body.entry).toMatchObject({ grade: 'saaf', kachraKg: '0.000', netKg: '10.000', fee: '80.00' });
    await post(`/pisai/${res.body.entry.id}/void`);
    expect(await walletOf(id)).toBe('60.000');
  });

  it('shows in the statement with its receipt number', async () => {
    const rows = (await owner.get(`/customers/${id}/statement`)).body.rows;
    expect(rows.find((r: { type: string }) => r.type === 'pisai_wallet')).toMatchObject({ deltaKg: '-40.000', receiptNo: expect.stringMatching(/^P-/) });
  });

  it('refuses more than the wallet holds, or no customer, and saves nothing', async () => {
    const cash = await cashTotal();
    expect((await post('/pisai', { customerId: id, fromWallet: true, grossKg: '61', grade: 'saaf' })).body.error).toBe('INSUFFICIENT_WALLET');
    expect((await post('/pisai', { fromWallet: true, grossKg: '5', grade: 'saaf' })).body.error).toBe('CUSTOMER_REQUIRED');
    expect(await walletOf(id)).toBe('60.000');
    expect(await cashTotal()).toBe(cash);
  });

  it('is corrected with the original rate, and void gives back wheat and cash', async () => {
    await setRates({ pisai_saaf: '9' });
    const fixed = await post(`/pisai/${job}/correct`, { customerId: id, fromWallet: true, grossKg: '50', grade: 'saaf', reason: 'weighed again' });
    expect(fixed.body.entry).toMatchObject({ netKg: '50.000', rate: '8.00', fee: '400.00' });
    expect(await walletOf(id)).toBe('50.000');
    const before = Number(await cashTotal());
    expect((await post(`/pisai/${fixed.body.entry.id}/void`)).status).toBe(200);
    expect(await walletOf(id)).toBe('100.000');
    expect(before - Number(await cashTotal())).toBe(400);
    await setRates({ pisai_saaf: '8' });
  });
});

describe('walk-in pisai and closed days', () => {
  it('charges the rate for the grade and records the cash', async () => {
    const before = Number(await cashTotal());
    const clean = await post('/pisai', { grossKg: '40', grade: 'saaf' });
    const unclean = await post('/pisai', { grossKg: '40', grade: 'ghair_saaf', kachraKg: '1.5', attaOutKg: '37' });
    expect(clean.body.cashDue).toBe('320.00');
    expect(unclean.body.entry).toMatchObject({ netKg: '38.500', fee: '385.00', receiptNo: expect.stringMatching(/^P-\d{4}$/) });
    expect(Number(await cashTotal()) - before).toBe(705);
  });

  it('needs a written reason to void once the day is closed', async () => {
    const made = await post('/pisai', { grossKg: '10', grade: 'saaf' });
    await db.insert(dayClosings).values({ entryDate: shopToday(), totals: {} });
    const url = `/pisai/${made.body.entry.id}/void`;
    expect((await post(url)).body.error).toBe('REASON_REQUIRED');
    expect((await post(url, { reason: 'customer cancelled' })).status).toBe(200);
  });
});

describe('correcting an entry', () => {
  const clean = (customerId: number, grossKg: string) => ({ customerId, grossKg, grade: 'saaf' });

  it('uses the original rates and date, not the current ones', async () => {
    await setRates(day1);
    const id = await newCustomer('Correct rates');
    const made = await post('/deposits', {
      customerId: id, grossKg: '100', grade: 'ghair_saaf', kachraKg: '4', safaiFeeMode: 'cash',
    });
    await setRates({ wheat: '200', safai_fee: '9' });
    const before = Number(await cashTotal());
    const res = await post(`/deposits/${made.body.entry.id}/correct`, {
      reason: 'wrong weight', customerId: id, grossKg: '90', grade: 'ghair_saaf', kachraKg: '4', safaiFeeMode: 'cash',
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ walletKg: '86.000', cashDue: '172.00' });
    expect(res.body.entry).toMatchObject({ wheatRate: '100.00', safaiRate: '2.00', createdAt: made.body.entry.createdAt });
    expect(res.body.entry.receiptNo).not.toBe(made.body.entry.receiptNo);
    expect(Number(await cashTotal()) - before).toBe(-20);
    expect((await owner.get(`/deposits/${made.body.entry.id}`)).body.status).toBe('void');
  });

  it('is judged on the final balance, so a partly used deposit can still be fixed', async () => {
    const id = await newCustomer('Correct used');
    const made = await post('/deposits', clean(id, '100'));
    await post('/withdrawals', { customerId: id, kg: '50' });
    const url = `/deposits/${made.body.entry.id}/correct`;
    expect((await post(url, { reason: 'typo', ...clean(id, '40') })).status).toBe(409);
    expect(await walletOf(id)).toBe('50.000');
    expect((await post(url, { reason: 'typo', ...clean(id, '90') })).body.walletKg).toBe('40.000');
    const statement = (await owner.get(`/customers/${id}/statement`)).body.rows;
    expect(statement.every((r: { balanceKg: string }) => !r.balanceKg.startsWith('-'))).toBe(true);
  });

  it('moves an entry to the right customer', async () => {
    const wrong = await newCustomer('Wrong person');
    const right = await newCustomer('Right person');
    const made = await post('/deposits', clean(wrong, '30'));
    await post(`/deposits/${made.body.entry.id}/correct`, { reason: 'wrong customer', ...clean(right, '30') });
    expect([await walletOf(wrong), await walletOf(right)]).toEqual(['0.000', '30.000']);
  });

  it('previews an atta correction with the restored wheat and old rates', async () => {
    await setRates(day1);
    const id = await newCustomer('Correct atta');
    await post('/deposits', clean(id, '22'));
    const made = await post('/issues', { customerId: id, attaKg: '20' });
    await setRates(day2);
    const body = { customerId: id, attaKg: '10' };
    const preview = await post('/issues/preview', { ...body, replaces: made.body.entry.id });
    expect(preview.body).toMatchObject({ pisaiRate: '8.00', walletKg: '22.000', walletAfterKg: '12.000', cashDue: '80.00' });
    const res = await post(`/issues/${made.body.entry.id}/correct`, { reason: 'typo', ...body });
    expect(res.body.walletKg).toBe('12.000');
  });

  it('needs a reason, and a failed correction leaves the old entry active', async () => {
    const id = await newCustomer('Correct fail');
    const made = await post('/deposits', clean(id, '10'));
    const url = `/deposits/${made.body.entry.id}/correct`;
    expect((await post(url, clean(id, '9'))).status).toBe(400);
    expect((await post(url, { reason: 'x', ...clean(999999, '9') })).status).toBe(404);
    expect((await owner.get(`/deposits/${made.body.entry.id}`)).body.status).toBe('active');
    expect(await walletOf(id)).toBe('10.000');
  });

  it('fills the dashboard', async () => {
    const res = await owner.get('/dashboard');
    expect(res.status).toBe(200);
    expect(Number(res.body.depositsKg)).toBeGreaterThan(0);
    expect((await owner.get('/pisai')).body.length).toBeGreaterThan(0);
  });
});
