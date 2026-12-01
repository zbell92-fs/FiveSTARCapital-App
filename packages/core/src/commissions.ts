import { type Cents, applyRate, splitByWeights } from "./money.js";

/**
 * Commission events: each describes one payout and what triggers it.
 * The app stores these as pending until the trigger happens, then queues them
 * for PM / Office Manager approval.
 */
export type Trigger =
  | "first_non_deposit_payment"
  | "midpoint_milestone_payment"
  | "completion_payment"
  | "start_payment"
  | "final_payment"
  | "closing_signatures"
  | "design_concept"
  | "design_final"
  | "client_paid_invoice"
  | "planting_plan_delivered";

export interface CommissionEvent {
  role: "salesperson" | "pm" | "designer";
  trigger: Trigger;
  amount: Cents;
  note?: string;
}

// ---------------------------------------------------------------- Sales

export interface SalesCommissionSettings {
  /** 0.08 standard, 0.09 Erik Peri, 0 for Mark Chester. */
  rate: number;
  /** Jobs above this are paid in thirds instead of halves. */
  largeJobThreshold: Cents;
  /** Cost share above which the payout is docked. */
  dockAboveCostPct: number;
  /** Share of the payout removed when docked (set by Tim and Shamarie). */
  dockPct: number;
}

export const DEFAULT_SALES_SETTINGS: SalesCommissionSettings = {
  rate: 0.08,
  largeJobThreshold: 50_000_00,
  dockAboveCostPct: 0.6,
  dockPct: 0, // placeholder until Tim and Shamarie set it
};

export function salesCommission(
  contractPrice: Cents,
  jobCostPct: number | null,
  settings: SalesCommissionSettings = DEFAULT_SALES_SETTINGS,
): CommissionEvent[] {
  let total = applyRate(contractPrice, settings.rate);
  let note: string | undefined;
  if (jobCostPct !== null && jobCostPct > settings.dockAboveCostPct && settings.dockPct > 0) {
    total = total - applyRate(total, settings.dockPct);
    note = `Docked ${(settings.dockPct * 100).toFixed(1)}%: job cost over ${settings.dockAboveCostPct * 100}%`;
  }
  if (total === 0) return [];
  if (contractPrice > settings.largeJobThreshold) {
    const [a, b, c] = splitByWeights(total, [1, 1, 1]);
    return [
      { role: "salesperson", trigger: "first_non_deposit_payment", amount: a!, note },
      { role: "salesperson", trigger: "midpoint_milestone_payment", amount: b!, note },
      { role: "salesperson", trigger: "completion_payment", amount: c!, note },
    ];
  }
  const [a, b] = splitByWeights(total, [1, 1]);
  return [
    { role: "salesperson", trigger: "first_non_deposit_payment", amount: a!, note },
    { role: "salesperson", trigger: "completion_payment", amount: b!, note },
  ];
}

/**
 * The "midpoint milestone" for large jobs: the first milestone at which the
 * cumulative scheduled amount reaches half the contract. (Assumption to confirm.)
 */
export function midpointMilestoneIndex(milestoneAmounts: Cents[]): number {
  const total = milestoneAmounts.reduce((a, b) => a + b, 0);
  let running = 0;
  for (let i = 0; i < milestoneAmounts.length; i++) {
    running += milestoneAmounts[i]!;
    if (running * 2 >= total) return i;
  }
  return Math.max(0, milestoneAmounts.length - 1);
}

// ---------------------------------------------------------------- PM

/** PM: 4.5% of jobs they manage = 1.75% start, 1.75% final, 1% at closing signatures. */
export const PM_SPLIT = { start: 0.0175, final: 0.0175, closing: 0.01 };

export function pmCommission(contractPrice: Cents, split = PM_SPLIT): CommissionEvent[] {
  return [
    { role: "pm", trigger: "start_payment", amount: applyRate(contractPrice, split.start) },
    { role: "pm", trigger: "final_payment", amount: applyRate(contractPrice, split.final) },
    { role: "pm", trigger: "closing_signatures", amount: applyRate(contractPrice, split.closing) },
  ];
}

// ---------------------------------------------------------------- Design

export const DESIGN_RATES = { designer: 0.6, salesperson: 0.2 };
export const PLANTING_PLAN_FLAT: Cents = 350_00;
export const ADDITIONAL_DESIGN_DESIGNER_RATE = 0.6;

/** Design contract: designer 60%, salesperson 20%, each half at concept and half at final. */
export function designCommission(designPrice: Cents, rates = DESIGN_RATES): CommissionEvent[] {
  const events: CommissionEvent[] = [];
  for (const role of ["designer", "salesperson"] as const) {
    const [concept, final] = splitByWeights(applyRate(designPrice, rates[role]), [1, 1]);
    events.push({ role, trigger: "design_concept", amount: concept! });
    events.push({ role, trigger: "design_final", amount: final! });
  }
  return events;
}

/** Stand-alone "Additional Design" invoice: designer earns 60% of the pre-tax amount once paid. */
export const additionalDesignPayout = (invoicePreTax: Cents): CommissionEvent => ({
  role: "designer",
  trigger: "client_paid_invoice",
  amount: applyRate(invoicePreTax, ADDITIONAL_DESIGN_DESIGNER_RATE),
});

export const plantingPlanPayout = (): CommissionEvent => ({
  role: "designer",
  trigger: "planting_plan_delivered",
  amount: PLANTING_PLAN_FLAT,
});
