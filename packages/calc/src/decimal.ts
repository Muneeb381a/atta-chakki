import { Decimal } from 'decimal.js';

export const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export type Dec = InstanceType<typeof D>;

/** Weight and money are passed as strings or Decimals, never as JS numbers. */
export type Num = string | Dec;

export type CalcErrorCode =
  | 'INVALID_NUMBER'
  | 'MUST_BE_POSITIVE'
  | 'MUST_NOT_BE_NEGATIVE'
  | 'TOO_MANY_DECIMALS'
  | 'KACHRA_NOT_ALLOWED'
  | 'KACHRA_TOO_HIGH'
  | 'INSUFFICIENT_WALLET';

export class CalcError extends Error {
  constructor(
    readonly code: CalcErrorCode,
    readonly field: string,
  ) {
    super(`${code}: ${field}`);
    this.name = 'CalcError';
  }
}

export const KG_DP = 3;
export const RS_DP = 2;

export const roundKg = (v: Dec): Dec => v.toDecimalPlaces(KG_DP);
export const roundRs = (v: Dec): Dec => v.toDecimalPlaces(RS_DP);
/** Cash handed over the counter is always whole rupees. */
export const roundCash = (v: Dec): Dec => v.toDecimalPlaces(0);

function parse(value: Num, field: string, maxDp: number): Dec {
  if (typeof value === 'number') throw new CalcError('INVALID_NUMBER', field);
  let d: Dec;
  try {
    d = new D(value);
  } catch {
    throw new CalcError('INVALID_NUMBER', field);
  }
  if (!d.isFinite()) throw new CalcError('INVALID_NUMBER', field);
  if (d.decimalPlaces() > maxDp) throw new CalcError('TOO_MANY_DECIMALS', field);
  return d;
}

export function nonNegative(value: Num, field: string, maxDp: number): Dec {
  const d = parse(value, field, maxDp);
  if (d.lt(0)) throw new CalcError('MUST_NOT_BE_NEGATIVE', field);
  return d;
}

export function positive(value: Num, field: string, maxDp: number): Dec {
  const d = parse(value, field, maxDp);
  if (d.lte(0)) throw new CalcError('MUST_BE_POSITIVE', field);
  return d;
}

export function signed(value: Num, field: string, maxDp: number): Dec {
  return parse(value, field, maxDp);
}
