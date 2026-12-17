// Acceptance tests from section 3 of ATTA-CHAKKI-PLAN.md.
import { describe, expect, it } from 'vitest';
import {
  applyToWallet, attaBill, netKg, pisaiFee, reverseDeltas, safaiFee, settleFromWallet,
} from '../src';

const day1 = { wheat: '100', atta: '110', safai: '2' };
const day2 = { wheat: '105', atta: '115', safai: '2' };

describe('wallet customer story (rows 1-5)', () => {
  let wallet = '0';

  it('1. deposit 100 kg ghair_saaf, kachra 4, safai fee in cash', () => {
    const net = netKg('100', 'ghair_saaf', '4');
    const fee = safaiFee({ netKg: net, grade: 'ghair_saaf', safaiRate: day1.safai, wheatRate: day1.wheat, mode: 'cash' });
    wallet = applyToWallet(wallet, [net]).toFixed(3);
    expect(net.toFixed(3)).toBe('96.000');
    expect(fee.cashDue.toFixed(2)).toBe('192.00');
    expect(fee.feeKgFromWallet.toFixed(3)).toBe('0.000');
    expect(wallet).toBe('96.000');
  });

  it('2. issue 20 kg atta on day 1', () => {
    const bill = attaBill('20', day1.atta);
    const s = settleFromWallet({ bill, walletKg: wallet, wheatRate: day1.wheat });
    wallet = s.walletAfterKg.toFixed(3);
    expect(bill.toFixed(2)).toBe('2200.00');
    expect(s.wheatUsedKg.toFixed(3)).toBe('22.000');
    expect(s.cashDue.toFixed(2)).toBe('0.00');
    expect(wallet).toBe('74.000');
  });

  it('3. deposit 50 kg saaf has no safai fee', () => {
    const net = netKg('50', 'saaf');
    const fee = safaiFee({ netKg: net, grade: 'saaf', safaiRate: day1.safai, wheatRate: day1.wheat, mode: 'cash' });
    wallet = applyToWallet(wallet, [net]).toFixed(3);
    expect(fee.fee.toFixed(2)).toBe('0.00');
    expect(wallet).toBe('124.000');
  });

  it('4. issue 80 kg atta on day 2', () => {
    const bill = attaBill('80', day2.atta);
    const s = settleFromWallet({ bill, walletKg: wallet, wheatRate: day2.wheat });
    wallet = s.walletAfterKg.toFixed(3);
    expect(bill.toFixed(2)).toBe('9200.00');
    expect(s.wheatUsedKg.toFixed(3)).toBe('87.619');
    expect(s.cashDue.toFixed(2)).toBe('0.00');
    expect(wallet).toBe('36.381');
  });

  it('5. issue 50 kg atta on day 2 empties the wallet and takes cash', () => {
    const bill = attaBill('50', day2.atta);
    const s = settleFromWallet({ bill, walletKg: wallet, wheatRate: day2.wheat });
    expect(bill.toFixed(2)).toBe('5750.00');
    expect(s.covered.toFixed(2)).toBe('3820.01');
    expect(s.cashDue.toFixed(2)).toBe('1930.00');
    expect(s.walletAfterKg.toFixed(3)).toBe('0.000');
  });
});

describe('other rules', () => {
  it('safai fee paid from the wallet', () => {
    const fee = safaiFee({ netKg: '96', grade: 'ghair_saaf', safaiRate: '2', wheatRate: '100', mode: 'wallet' });
    expect(fee.fee.toFixed(2)).toBe('192.00');
    expect(fee.cashDue.toFixed(2)).toBe('0.00');
    expect(fee.feeKgFromWallet.toFixed(3)).toBe('1.920');
    expect(applyToWallet('0', ['96', fee.feeKgFromWallet.negated()]).toFixed(3)).toBe('94.080');
  });

  it('rejects a wheat return larger than the balance', () => {
    expect(() => applyToWallet('10', ['-10.001'])).toThrow('INSUFFICIENT_WALLET');
  });

  it('rejects voiding a partly consumed deposit', () => {
    expect(() => applyToWallet('74', reverseDeltas(['96']))).toThrow('INSUFFICIENT_WALLET');
  });

  it('voiding a deposit with a wallet-paid fee restores the earlier balance', () => {
    expect(applyToWallet('94.080', reverseDeltas(['96', '-1.920'])).toFixed(3)).toBe('0.000');
  });

  it('voiding an atta issue restores exactly wheat_used_kg', () => {
    expect(applyToWallet('36.381', reverseDeltas(['-87.619'])).toFixed(3)).toBe('124.000');
  });

  it('walk-in pisai, saaf and ghair_saaf', () => {
    const rates = { saaf: '8', ghairSaaf: '10' };
    const clean = pisaiFee({ grossKg: '40', netKg: netKg('40', 'saaf'), grade: 'saaf', rates });
    const net = netKg('40', 'ghair_saaf', '1.5');
    const unclean = pisaiFee({ grossKg: '40', netKg: net, grade: 'ghair_saaf', rates });
    expect(clean.fee.toFixed(2)).toBe('320.00');
    expect(net.toFixed(3)).toBe('38.500');
    expect(unclean.fee.toFixed(2)).toBe('385.00');
  });
});
