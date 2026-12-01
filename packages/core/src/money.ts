/**
 * All money is stored and calculated in whole cents (integers) to avoid
 * floating-point rounding errors. Convert to dollars only for display.
 */
export type Cents = number;

export const dollars = (amount: number): Cents => Math.round(amount * 100);

export const toDollars = (cents: Cents): number => cents / 100;

export const formatUSD = (cents: Cents): string =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

/** Multiply cents by a rate (e.g. 0.08) and round to the nearest cent. */
export const applyRate = (cents: Cents, rate: number): Cents => Math.round(cents * rate);

export const sum = (values: Cents[]): Cents => values.reduce((a, b) => a + b, 0);

/**
 * Split an amount into parts by weight so the parts always add back up to the
 * exact total (any leftover cent goes to the last part).
 */
export function splitByWeights(total: Cents, weights: number[]): Cents[] {
  const weightTotal = weights.reduce((a, b) => a + b, 0);
  if (weights.length === 0 || weightTotal === 0) return weights.map(() => 0);
  const parts = weights.map((w) => Math.floor((total * w) / weightTotal));
  const remainder = total - sum(parts);
  parts[parts.length - 1]! += remainder;
  return parts;
}
