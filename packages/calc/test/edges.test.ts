import { describe, expect, it } from 'vitest';
import { attaBill, CalcError, D, kgToMan, netKg, pisaiFee, safaiFee, settleFromWallet, wastagePct } from '../src';

describe('input validation', () => {
  const cases: [string, () => unknown, string][] = [
    ['zero gross', () => netKg('0', 'saaf'), 'MUST_BE_POSITIVE'],
    ['negative kachra', () => netKg('10', 'ghair_saaf', '-1'), 'MUST_NOT_BE_NEGATIVE'],
    ['kachra on saaf', () => netKg('10', 'saaf', '1'), 'KACHRA_NOT_ALLOWED'],
    ['kachra equal to gross', () => netKg('10', 'ghair_saaf', '10'), 'KACHRA_TOO_HIGH'],
    ['4 decimals of kg', () => netKg('1.0001', 'saaf'), 'TOO_MANY_DECIMALS'],
    ['3 decimals of rupees', () => attaBill('1', '1.001'), 'TOO_MANY_DECIMALS'],
    ['not a number', () => netKg('abc', 'saaf'), 'INVALID_NUMBER'],
    ['infinity', () => netKg('Infinity', 'saaf'), 'INVALID_NUMBER'],
    ['a JS number', () => netKg(10 as unknown as string, 'saaf'), 'INVALID_NUMBER'],
  ];
  it.each(cases)('rejects %s', (_name, run, code) => {
    expect(run).toThrow(CalcError);
    expect(run).toThrow(code);
  });
});

describe('helpers', () => {
  it('wastage percentage', () => {
    expect(wastagePct('100', '4').toFixed(2)).toBe('4.00');
  });

  it('kg to man', () => {
    expect(kgToMan('100').toString()).toBe('2.5');
  });

  it('a covered bill never leaves paisa due from kg rounding', () => {
    // 100 / 150 = 0.667 kg after rounding; 0.667 x 150 = 100.05
    const s = settleFromWallet({ bill: '100', walletKg: '5', wheatRate: '150' });
    expect(s.wheatUsedKg.toFixed(3)).toBe('0.667');
    expect(s.covered.toFixed(2)).toBe('100.00');
    expect(s.cashDue.toFixed(2)).toBe('0.00');
  });

  it('cash safai fee and pisai fee are whole rupees', () => {
    const safai = safaiFee({ netKg: '10.25', grade: 'ghair_saaf', safaiRate: '2', wheatRate: '100', mode: 'cash' });
    expect(safai.fee.toFixed(2)).toBe('20.50');
    expect(safai.cashDue.toFixed(2)).toBe('21.00');
    const pisai = pisaiFee({ grossKg: '10.3', netKg: '10.3', grade: 'saaf', rates: { saaf: '8', ghairSaaf: '10' } });
    expect(pisai.fee.toFixed(2)).toBe('82.00');
  });

  it('empty wallet pays everything in cash', () => {
    const s = settleFromWallet({ bill: new D('500'), walletKg: '0', wheatRate: '100' });
    expect(s.cashDue.toFixed(2)).toBe('500.00');
  });

  it('pisai fee can be charged on gross weight (setting)', () => {
    const r = pisaiFee({ grossKg: '40', netKg: '38.5', grade: 'ghair_saaf', rates: { saaf: '8', ghairSaaf: '10' }, basis: 'gross' });
    expect(r.fee.toFixed(2)).toBe('400.00');
  });
});
