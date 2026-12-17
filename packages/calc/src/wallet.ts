import { CalcError, KG_DP, nonNegative, signed, type Dec, type Num } from './decimal';

/** Apply ledger deltas in order. The wallet can never go negative, not even in between. */
export function applyToWallet(walletKg: Num, deltas: Num[]): Dec {
  let balance = nonNegative(walletKg, 'wallet_kg', KG_DP);
  for (const delta of deltas) {
    balance = balance.plus(signed(delta, 'wheat_kg_delta', KG_DP));
    if (balance.lt(0)) throw new CalcError('INSUFFICIENT_WALLET', 'wallet_kg');
  }
  return balance;
}

/**
 * Deltas that reverse an entry's ledger rows. Order is reversed so that a
 * deposit + wallet-paid safai fee gives the fee back before removing the wheat.
 */
export function reverseDeltas(deltas: Num[]): Dec[] {
  return [...deltas].reverse().map((d) => signed(d, 'wheat_kg_delta', KG_DP).negated());
}
