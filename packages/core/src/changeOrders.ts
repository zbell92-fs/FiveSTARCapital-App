import { type Cents, applyRate } from "./money.js";
import { type PricedLine, totals, priceForCostPct } from "./lines.js";

/**
 * Change order commission tiers, paid on the change order PRICE.
 * Tiers are checked in order; the first tier whose maxCostPct the
 * change order is at or under wins. Above every tier = no commission.
 *
 * `rate` is paid when the change order is paid; `bonusRate` is paid as a
 * month-end bonus. Total commission = rate + bonusRate.
 */
export interface CommissionTier {
  /** Upper bound of cost as a share of price. `inclusive` decides whether the bound itself qualifies. */
  maxCostPct: number;
  inclusive: boolean;
  rate: number;
  bonusRate: number;
}

/** Standard PM tiers (from the current commission tracker script). */
export const STANDARD_CO_TIERS: CommissionTier[] = [
  { maxCostPct: 0.52, inclusive: false, rate: 0.10, bonusRate: 0.05 }, // under 52%: 15% (10 + 5 bonus)
  { maxCostPct: 0.61, inclusive: true, rate: 0.10, bonusRate: 0 }, // 52% to 61%: 10%
];

/** Scott Armstrong's tiers. Kept as data so rates can change in settings without code changes. */
export const SCOTT_ARMSTRONG_CO_TIERS: CommissionTier[] = [
  { maxCostPct: 0.52, inclusive: false, rate: 0.20, bonusRate: 0.05 }, // 25% (20 + 5 bonus)
  { maxCostPct: 0.61, inclusive: true, rate: 0.20, bonusRate: 0 }, // 20%
];

/** Above this cost share the owner is flagged to review (no commission zone). */
export const OWNER_REVIEW_COST_PCT = 0.61;

/** Below this cost share the cost is probably missing or wrong (tracker skips these). */
export const SUSPICIOUSLY_LOW_COST_PCT = 0.2;

export type ChangeOrderType = "client_billed" | "internal";
export type ChangeOrderOrigin = "client" | "sub" | "pm";

export interface ChangeOrderInput {
  type: ChangeOrderType;
  origin: ChangeOrderOrigin;
  /** Add lines have positive quantity; deduct (credit) lines have negative quantity. */
  lines: PricedLine[];
}

export interface CommissionResult {
  eligible: boolean;
  reason: string;
  totalRate: number;
  /** Paid when the change order is paid. */
  immediate: Cents;
  /** Paid as a month-end bonus. */
  monthEndBonus: Cents;
  total: Cents;
}

const noCommission = (reason: string): CommissionResult => ({
  eligible: false,
  reason,
  totalRate: 0,
  immediate: 0,
  monthEndBonus: 0,
  total: 0,
});

export function findTier(costPct: number, tiers: CommissionTier[]): CommissionTier | undefined {
  return tiers.find((t) => (t.inclusive ? costPct <= t.maxCostPct : costPct < t.maxCostPct));
}

export function changeOrderCommission(
  co: ChangeOrderInput,
  tiers: CommissionTier[] = STANDARD_CO_TIERS,
): CommissionResult {
  if (co.type === "internal") return noCommission("Internal change orders are not sold to the client");
  const t = totals(co.lines);
  if (t.price <= 0) return noCommission("Credits and $0 change orders earn no commission");
  if (t.cost <= 0 || t.costPct === null) return noCommission("No cost entered");
  if (t.costPct < SUSPICIOUSLY_LOW_COST_PCT) return noCommission("Cost under 20% of price; check the cost before paying commission");
  const tier = findTier(t.costPct, tiers);
  if (!tier) return noCommission(`Cost is ${(t.costPct * 100).toFixed(1)}% of price, over the commission limit`);
  const immediate = applyRate(t.price, tier.rate);
  const monthEndBonus = applyRate(t.price, tier.bonusRate);
  return {
    eligible: true,
    reason: `Cost is ${(t.costPct * 100).toFixed(1)}% of price`,
    totalRate: tier.rate + tier.bonusRate,
    immediate,
    monthEndBonus,
    total: immediate + monthEndBonus,
  };
}

/**
 * Live hint for the person building a change order: how much the price would
 * need to rise to reach the next better commission tier.
 */
export function nextTierHint(
  co: ChangeOrderInput,
  tiers: CommissionTier[] = STANDARD_CO_TIERS,
): { raisePriceBy: Cents; toRate: number } | null {
  const t = totals(co.lines);
  if (t.price <= 0 || t.cost <= 0 || t.costPct === null) return null;
  const current = findTier(t.costPct, tiers);
  const currentRate = current ? current.rate + current.bonusRate : 0;
  const better = tiers
    .filter((tier) => tier.rate + tier.bonusRate > currentRate)
    .sort((a, b) => b.maxCostPct - a.maxCostPct)[0];
  if (!better) return null;
  // Smallest price that lands inside the better tier.
  let target = priceForCostPct(t.cost, better.maxCostPct);
  if (!better.inclusive && t.cost / target >= better.maxCostPct) target += 1;
  return { raisePriceBy: target - t.price, toRate: better.rate + better.bonusRate };
}

export interface ReviewFlag {
  flagged: boolean;
  reasons: string[];
}

/** PMs approve change orders themselves; the owner is flagged to look at these. */
export function ownerReviewFlags(co: ChangeOrderInput): ReviewFlag {
  const reasons: string[] = [];
  const t = totals(co.lines);
  if (co.type === "internal") reasons.push("Absorbed internally (comes out of margin)");
  if (t.costPct !== null && t.costPct > OWNER_REVIEW_COST_PCT)
    reasons.push(`Cost is ${(t.costPct * 100).toFixed(1)}% of price (over 61%)`);
  return { flagged: reasons.length > 0, reasons };
}
