import { applyToWallet, D, netKg, pisaiFee, safaiFee, type Grade, type SafaiFeeMode } from '@chakki/calc';
import { and, eq } from 'drizzle-orm';
import { db } from '../db';
import { deposits, issues, pisaiJobs, withdrawals } from '../db/schema';
import { HttpError, SHOP_ID } from '../http';
import { audit, type Tx } from './audit';
import { shopToday } from './dates';
import { lockActiveCustomer, lockCustomer, nextReceiptNo, postCash, postLedger, type EntryTable, type LedgerRow } from './entry-common';
import { reverseEntry } from './void';
import { requireRates, type RateKind } from './rates';
import { getCustomer } from './customers';
import { getSettings } from './settings';

export interface DepositInput {
  customerId: number;
  grossKg: string;
  grade: Grade;
  kachraKg: string;
  safaiFeeMode?: SafaiFeeMode;
  note?: string;
}

/** Present when an entry replaces a voided one. */
interface Fix {
  date: Date;
  snapshot: Partial<Record<RateKind, string>>;
  oldCustomerId: number | null;
  /** Reversal rows still to be posted for oldCustomerId. */
  rows: LedgerRow[];
}

const original = (fix?: Fix) => fix && { date: shopToday(fix.date), snapshot: fix.snapshot };

/** The customer of the entry being written, plus any reversal rows that belong to the same wallet. */
async function target(tx: Tx, customerId: number, fix?: Fix) {
  const same = fix?.oldCustomerId === customerId;
  const customer = same ? await lockCustomer(tx, customerId) : await lockActiveCustomer(tx, customerId);
  if (fix && !same && fix.oldCustomerId) {
    await postLedger(tx, await lockCustomer(tx, fix.oldCustomerId), fix.rows);
  }
  const pending = same ? fix!.rows : [];
  const walletKg = pending.reduce((sum, r) => sum.plus(r.delta), new D(customer.walletKg)).toFixed(3);
  return { customer, pending, available: walletKg };
}

export const createDeposit = (input: DepositInput) => db.transaction((tx) => insertDeposit(tx, input));

async function insertDeposit(tx: Tx, input: DepositInput, fix?: Fix) {
    const { customer, pending } = await target(tx, input.customerId, fix);
    const net = netKg(input.grossKg, input.grade, input.kachraKg);
    const unclean = input.grade === 'ghair_saaf';
    const rates = await requireRates(unclean ? ['wheat', 'safai_fee'] : ['wheat'], tx, original(fix));
    const safaiRate = unclean ? rates.safai_fee : '0';
    const safai = safaiFee({
      netKg: net, grade: input.grade, safaiRate, wheatRate: rates.wheat, mode: input.safaiFeeMode ?? 'cash',
    });
    if (safai.fee.gt(0) && !input.safaiFeeMode) {
      throw new HttpError(400, 'FEE_MODE_REQUIRED', 'Choose how the safai fee is paid: cash or wallet');
    }

    const [entry] = await tx
      .insert(deposits)
      .values({
        shopId: SHOP_ID,
        receiptNo: await nextReceiptNo(tx, 'J'),
        customerId: customer.id,
        grossKg: input.grossKg,
        grade: input.grade,
        kachraKg: input.kachraKg,
        netKg: net.toFixed(3),
        safaiRate,
        safaiFee: safai.fee.toFixed(2),
        safaiFeeMode: safai.fee.gt(0) ? input.safaiFeeMode : null,
        wheatRate: rates.wheat,
        feeKgFromWallet: safai.feeKgFromWallet.toFixed(3),
        note: input.note,
        createdAt: fix?.date,
      })
      .returning();
    const ref = { table: 'deposits', id: entry!.id } as const;
    const walletKg = await postLedger(tx, customer, [
      ...pending,
      { type: 'deposit', delta: net, ref },
      { type: 'safai_fee_wallet', delta: safai.feeKgFromWallet.negated(), ref },
    ]);
    await postCash(tx, 'safai_fee', ref, safai.cashDue);
    await audit(tx, 'create', 'deposits', entry!.id, { new: entry });
    return { entry: entry!, cashDue: safai.cashDue.toFixed(2), walletKg };
}

/** Atta given from the wallet: wheat taken kg for kg, and the pisai fee is collected in cash. */
function settleIssue(attaKg: string, walletKg: string, pisaiRate: string) {
  const wheatUsedKg = new D(attaKg);
  const { fee } = pisaiFee({ grossKg: attaKg, netKg: attaKg, grade: 'saaf', rates: { saaf: pisaiRate, ghairSaaf: pisaiRate } });
  const walletAfterKg = applyToWallet(walletKg, [wheatUsedKg.negated()]);
  return { fee, wheatUsedKg, walletAfterKg };
}

export async function previewIssue(input: { customerId: number; attaKg: string; replaces?: number }) {
  const customer = await getCustomer(input.customerId);
  let walletKg = customer.walletKg;
  let from: { date: string; snapshot: Partial<Record<RateKind, string>> } | undefined;
  if (input.replaces) {
    const [old] = await db.select().from(issues).where(and(eq(issues.id, input.replaces), eq(issues.shopId, SHOP_ID)));
    if (!old || old.status === 'void') throw new HttpError(404, 'ENTRY_NOT_FOUND', 'Entry not found');
    from = { date: shopToday(old.createdAt), snapshot: old.pisaiRate ? { pisai_saaf: old.pisaiRate } : {} };
    if (old.customerId === customer.id) walletKg = new D(walletKg).plus(old.wheatUsedKg).toFixed(3);
  }
  const rates = await requireRates(['pisai_saaf'], undefined, from);
  const s = settleIssue(input.attaKg, walletKg, rates.pisai_saaf);
  return {
    pisaiRate: rates.pisai_saaf,
    wheatUsedKg: s.wheatUsedKg.toFixed(3),
    walletKg,
    walletAfterKg: s.walletAfterKg.toFixed(3),
    cashDue: s.fee.toFixed(2),
  };
}

export interface IssueInput {
  customerId: number;
  attaKg: string;
  note?: string;
}

export const createIssue = (input: IssueInput) => db.transaction((tx) => insertIssue(tx, input));

async function insertIssue(tx: Tx, input: IssueInput, fix?: Fix) {
    const { customer, pending, available } = await target(tx, input.customerId, fix);
    const rates = await requireRates(['pisai_saaf'], tx, original(fix));
    const s = settleIssue(input.attaKg, available, rates.pisai_saaf);
    const [entry] = await tx
      .insert(issues)
      .values({
        shopId: SHOP_ID,
        receiptNo: await nextReceiptNo(tx, 'A'),
        customerId: customer.id,
        attaKg: input.attaKg,
        attaRate: '0',
        wheatRate: '0',
        pisaiRate: rates.pisai_saaf,
        billTotal: s.fee.toFixed(2),
        wheatUsedKg: s.wheatUsedKg.toFixed(3),
        cashPaid: s.fee.toFixed(2),
        note: input.note,
        createdAt: fix?.date,
      })
      .returning();
    const ref = { table: 'issues', id: entry!.id } as const;
    const walletKg = await postLedger(tx, customer, [...pending, { type: 'issue', delta: s.wheatUsedKg.negated(), ref }]);
    await postCash(tx, 'issue_cash', ref, s.fee);
    await audit(tx, 'create', 'issues', entry!.id, { new: entry });
    return { entry: entry!, cashDue: s.fee.toFixed(2), walletKg };
}

export interface WithdrawalInput {
  customerId: number;
  kg: string;
  note?: string;
}

export const createWithdrawal = (input: WithdrawalInput) => db.transaction((tx) => insertWithdrawal(tx, input));

async function insertWithdrawal(tx: Tx, input: WithdrawalInput, fix?: Fix) {
    const { customer, pending } = await target(tx, input.customerId, fix);
    const [entry] = await tx
      .insert(withdrawals)
      .values({
        shopId: SHOP_ID,
        receiptNo: await nextReceiptNo(tx, 'W'),
        customerId: customer.id,
        kg: input.kg,
        note: input.note,
        createdAt: fix?.date,
      })
      .returning();
    const walletKg = await postLedger(tx, customer, [
      ...pending,
      { type: 'withdrawal', delta: new D(input.kg).negated(), ref: { table: 'withdrawals', id: entry!.id } },
    ]);
    await audit(tx, 'create', 'withdrawals', entry!.id, { new: entry });
    return { entry: entry!, walletKg };
}

export interface PisaiInput {
  customerId?: number;
  customerLabel?: string;
  grossKg: string;
  grade: Grade;
  kachraKg: string;
  attaOutKg?: string;
  /** Grind wheat that is in this customer's wallet; the weight leaves the wallet. */
  fromWallet?: boolean;
}

export const createPisai = (input: PisaiInput) => db.transaction((tx) => insertPisai(tx, input));

async function insertPisai(tx: Tx, input: PisaiInput, fix?: Fix) {
    const fromWallet = input.fromWallet === true;
    if (fromWallet && !input.customerId) {
      throw new HttpError(400, 'CUSTOMER_REQUIRED', 'Choose the customer whose wheat is being ground');
    }
    // Wallet wheat is already clean: no kachra, and the clean-wheat rate applies.
    const grade: Grade = fromWallet ? 'saaf' : input.grade;
    const kachraKg = fromWallet ? '0' : input.kachraKg;
    const walletSide = fromWallet ? await target(tx, input.customerId!, fix) : null;
    if (!fromWallet && input.customerId && input.customerId !== fix?.oldCustomerId) await lockActiveCustomer(tx, input.customerId);
    const net = netKg(input.grossKg, grade, kachraKg);
    const kind = grade === 'saaf' ? 'pisai_saaf' : 'pisai_ghair_saaf';
    const rate = (await requireRates([kind], tx, original(fix)))[kind];
    const basis = (await getSettings(tx)).pisai_fee_basis;
    const { fee } = pisaiFee({
      grossKg: input.grossKg, netKg: net, grade, rates: { saaf: rate, ghairSaaf: rate }, basis,
    });
    const [entry] = await tx
      .insert(pisaiJobs)
      .values({
        shopId: SHOP_ID,
        receiptNo: await nextReceiptNo(tx, 'P'),
        customerId: input.customerId,
        customerLabel: input.customerLabel,
        fromWallet,
        grossKg: input.grossKg,
        grade,
        kachraKg,
        netKg: net.toFixed(3),
        attaOutKg: input.attaOutKg,
        rate,
        fee: fee.toFixed(2),
        createdAt: fix?.date,
      })
      .returning();
    const ref = { table: 'pisai_jobs', id: entry!.id } as const;
    const walletKg = walletSide
      ? await postLedger(tx, walletSide.customer, [...walletSide.pending, { type: 'pisai_wallet', delta: net.negated(), ref }])
      : undefined;
    await postCash(tx, 'pisai', ref, fee);
    await audit(tx, 'create', 'pisai_jobs', entry!.id, { new: entry });
    return { entry: entry!, cashDue: fee.toFixed(2), walletKg };
}

/** Which of the old entry's rates carry over to its correction. */
function snapshotOf(name: EntryTable, old: Record<string, any>): Fix['snapshot'] {
  if (name === 'deposits') {
    return { wheat: old.wheatRate, ...(old.grade === 'ghair_saaf' ? { safai_fee: old.safaiRate } : {}) };
  }
  if (name === 'issues') return old.pisaiRate ? { pisai_saaf: old.pisaiRate } : {};
  if (name === 'pisai_jobs') return { [old.grade === 'saaf' ? 'pisai_saaf' : 'pisai_ghair_saaf']: old.rate };
  return {};
}

/** Business rule 10: void and re-enter inside one transaction, with a reason. */
function correct<I extends { customerId?: number }, R>(
  name: EntryTable,
  insert: (tx: Tx, input: I, fix: Fix) => Promise<R>,
) {
  return (id: number, input: I, reason: string) =>
    db.transaction(async (tx) => {
      const { old, rows } = await reverseEntry(tx, name, id, reason);
      return insert(tx, input, {
        date: old.createdAt,
        snapshot: snapshotOf(name, old),
        oldCustomerId: old.customerId,
        rows,
      });
    });
}

export const correctDeposit = correct('deposits', insertDeposit);
export const correctIssue = correct('issues', insertIssue);
export const correctWithdrawal = correct('withdrawals', insertWithdrawal);
export const correctPisai = correct('pisai_jobs', insertPisai);
