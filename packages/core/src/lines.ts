import { type Cents, sum } from "./money.js";

/** A priced line on a quote or change order. Unit cost = what the sub is paid. */
export interface PricedLine {
  id: string;
  description: string;
  quantity: number;
  unit: string; // sqft, lnft, unit, hour, yard, ...
  unitCost: Cents; // what FiveSTAR/Capital pays the sub per unit
  unitPrice: Cents; // what the client pays per unit
  trade?: string; // concrete, pavers, sod, planting, patio-covers, ...
  /** Optional add-ons only count when the client selects them. */
  isOption?: boolean;
  optionSelected?: boolean;
}

export const lineCost = (l: PricedLine): Cents => Math.round(l.quantity * l.unitCost);
export const linePrice = (l: PricedLine): Cents => Math.round(l.quantity * l.unitPrice);

/** Lines that are actually part of the sold work (unselected options excluded). */
export const activeLines = (lines: PricedLine[]): PricedLine[] =>
  lines.filter((l) => !l.isOption || l.optionSelected);

export interface Totals {
  price: Cents;
  cost: Cents;
  profit: Cents;
  /** Cost as a share of price (0.52 = 52%). Null when price is zero. */
  costPct: number | null;
  /** Gross margin (1 - costPct). Null when price is zero. */
  marginPct: number | null;
}

export function totals(lines: PricedLine[]): Totals {
  const active = activeLines(lines);
  const price = sum(active.map(linePrice));
  const cost = sum(active.map(lineCost));
  const costPct = price === 0 ? null : cost / price;
  return {
    price,
    cost,
    profit: price - cost,
    costPct,
    marginPct: costPct === null ? null : 1 - costPct,
  };
}

/**
 * Price needed to hit a target cost percentage.
 * e.g. cost $12 at 45% cost -> price $26.67.
 */
export const priceForCostPct = (cost: Cents, targetCostPct: number): Cents =>
  Math.ceil(cost / targetCostPct);
