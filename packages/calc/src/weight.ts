import { CalcError, D, KG_DP, nonNegative, positive, type Dec, type Num } from './decimal';

export type Grade = 'saaf' | 'ghair_saaf';

export const KG_PER_MAN = 40;

/** Clean weight after removing kachra. Clean (saaf) wheat cannot have kachra. */
export function netKg(grossKg: Num, grade: Grade, kachraKg: Num = '0'): Dec {
  const gross = positive(grossKg, 'gross_kg', KG_DP);
  const kachra = nonNegative(kachraKg, 'kachra_kg', KG_DP);
  if (grade === 'saaf' && !kachra.isZero()) throw new CalcError('KACHRA_NOT_ALLOWED', 'kachra_kg');
  if (kachra.gte(gross)) throw new CalcError('KACHRA_TOO_HIGH', 'kachra_kg');
  return gross.minus(kachra);
}

/** Kachra as a percentage of gross weight, 2 decimals. */
export function wastagePct(grossKg: Num, kachraKg: Num): Dec {
  const gross = positive(grossKg, 'gross_kg', KG_DP);
  const kachra = nonNegative(kachraKg, 'kachra_kg', KG_DP);
  return kachra.div(gross).times(100).toDecimalPlaces(2);
}

export function kgToMan(kg: Num): Dec {
  return new D(nonNegative(kg, 'kg', KG_DP)).div(KG_PER_MAN);
}
