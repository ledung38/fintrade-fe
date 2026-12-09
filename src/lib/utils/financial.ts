import BigNumber from "bignumber.js";

/**
 * Financial arithmetic & display helpers using BigNumber.js (zero IEEE 754 float drift).
 */
export function toBigNumber(value: string | number | null | undefined): BigNumber {
  if (value === null || value === undefined || value === "") {
    return new BigNumber(0);
  }
  const bn = new BigNumber(value);
  return bn.isFinite() ? bn : new BigNumber(0);
}

export function formatFinancial(
  value: string | number | null | undefined,
  decimals = 2,
  options?: { trimTrailingZeros?: boolean; showSign?: boolean },
): string {
  const bn = toBigNumber(value);
  const sign = options?.showSign && bn.isGreaterThan(0) ? "+" : "";
  const formatted = bn.toFormat(decimals, BigNumber.ROUND_DOWN);
  if (!options?.trimTrailingZeros || decimals <= 0) {
    return `${sign}${formatted}`;
  }
  const trimmed = formatted.replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "");
  return `${sign}${trimmed}`;
}

export function multiplyFinancial(
  a: string | number,
  b: string | number,
  decimals = 8,
): string {
  return toBigNumber(a)
    .multipliedBy(toBigNumber(b))
    .toFixed(decimals, BigNumber.ROUND_DOWN);
}

export function divideFinancial(
  a: string | number,
  b: string | number,
  decimals = 8,
): string {
  const divisor = toBigNumber(b);
  if (divisor.isZero()) return new BigNumber(0).toFixed(decimals);
  return toBigNumber(a).dividedBy(divisor).toFixed(decimals, BigNumber.ROUND_DOWN);
}

export function isPositiveFinancial(value: string | number | null | undefined): boolean {
  return toBigNumber(value).isGreaterThan(0);
}
