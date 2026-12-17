import { D, KG_DP, nonNegative, positive, roundCash, roundKg, roundRs, RS_DP, type Dec, type Num } from './decimal';
import type { Grade } from './weight';

export type SafaiFeeMode = 'cash' | 'wallet';

export interface SafaiFeeInput {
  netKg: Num;
  grade: Grade;
  safaiRate: Num;
  wheatRate: Num;
  mode: SafaiFeeMode;
}

export interface SafaiFeeResult {
  fee: Dec;
  cashDue: Dec;
  feeKgFromWallet: Dec;
}

export function safaiFee(input: SafaiFeeInput): SafaiFeeResult {
  const net = positive(input.netKg, 'net_kg', KG_DP);
  const rate = nonNegative(input.safaiRate, 'safai_rate', RS_DP);
  const wheatRate = positive(input.wheatRate, 'wheat_rate', RS_DP);
  const zero = new D(0);

  const fee = input.grade === 'ghair_saaf' ? roundRs(net.times(rate)) : zero;
  if (input.mode === 'wallet') {
    return { fee, cashDue: zero, feeKgFromWallet: roundKg(fee.div(wheatRate)) };
  }
  return { fee, cashDue: roundCash(fee), feeKgFromWallet: zero };
}

export function attaBill(attaKg: Num, attaRate: Num): Dec {
  const kg = positive(attaKg, 'atta_kg', KG_DP);
  const rate = positive(attaRate, 'atta_rate', RS_DP);
  return roundRs(kg.times(rate));
}

export interface SettlementResult {
  wheatNeededKg: Dec;
  wheatUsedKg: Dec;
  covered: Dec;
  cashDue: Dec;
  walletAfterKg: Dec;
}

/** Pay an atta bill from the wheat wallet; whatever is not covered is due in cash. */
export function settleFromWallet(input: { bill: Num; walletKg: Num; wheatRate: Num }): SettlementResult {
  const bill = nonNegative(input.bill, 'bill', RS_DP);
  const wallet = nonNegative(input.walletKg, 'wallet_kg', KG_DP);
  const wheatRate = positive(input.wheatRate, 'wheat_rate', RS_DP);

  const wheatNeededKg = roundKg(bill.div(wheatRate));
  const fullyCovered = wheatNeededKg.lte(wallet);
  const wheatUsedKg = fullyCovered ? wheatNeededKg : wallet;
  // When the wallet covers the bill, the 3-decimal kg rounding must not leave a few paisa due.
  const covered = fullyCovered ? bill : D.min(bill, roundRs(wheatUsedKg.times(wheatRate)));

  return {
    wheatNeededKg,
    wheatUsedKg,
    covered,
    cashDue: roundCash(bill.minus(covered)),
    walletAfterKg: wallet.minus(wheatUsedKg),
  };
}

export type PisaiFeeBasis = 'net' | 'gross';

export interface PisaiFeeInput {
  grossKg: Num;
  netKg: Num;
  grade: Grade;
  rates: { saaf: Num; ghairSaaf: Num };
  basis?: PisaiFeeBasis;
}

export function pisaiFee(input: PisaiFeeInput): { rate: Dec; chargedKg: Dec; fee: Dec } {
  const gross = positive(input.grossKg, 'gross_kg', KG_DP);
  const net = positive(input.netKg, 'net_kg', KG_DP);
  const rate = nonNegative(
    input.grade === 'saaf' ? input.rates.saaf : input.rates.ghairSaaf,
    'pisai_rate',
    RS_DP,
  );
  const chargedKg = input.basis === 'gross' ? gross : net;
  return { rate, chargedKg, fee: roundCash(chargedKg.times(rate)) };
}
