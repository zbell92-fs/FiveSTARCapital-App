import { describe, expect, it } from "vitest";
import {
  dollars,
  totals,
  priceForCostPct,
  changeOrderCommission,
  nextTierHint,
  ownerReviewFlags,
  SCOTT_ARMSTRONG_CO_TIERS,
  salesCommission,
  DEFAULT_SALES_SETTINGS,
  midpointMilestoneIndex,
  pmCommission,
  designCommission,
  additionalDesignPayout,
  plantingPlanPayout,
  buildSubContracts,
  unassignedLines,
  projectLedger,
  cslbMaxDeposit,
  splitByWeights,
  type PricedLine,
  type ChangeOrderInput,
} from "../src/index";

/** A one-line change order like the ones in Jobber today. */
const co = (price: number, cost: number, type: ChangeOrderInput["type"] = "client_billed"): ChangeOrderInput => ({
  type,
  origin: "pm",
  lines: [{ id: "l1", description: "work", quantity: 1, unit: "unit", unitCost: dollars(cost), unitPrice: dollars(price) }],
});

describe("money", () => {
  it("splits without losing cents", () => {
    expect(splitByWeights(100, [1, 1, 1])).toEqual([33, 33, 34]);
  });
});

describe("line totals and margin", () => {
  it("ignores unselected options", () => {
    const lines: PricedLine[] = [
      { id: "a", description: "Pavers", quantity: 450, unit: "sqft", unitCost: dollars(12), unitPrice: dollars(25) },
      { id: "b", description: "Lighting", quantity: 1, unit: "unit", unitCost: dollars(1000), unitPrice: dollars(2500), isOption: true },
    ];
    const t = totals(lines);
    expect(t.price).toBe(dollars(11250));
    expect(t.cost).toBe(dollars(5400));
    expect(t.costPct).toBeCloseTo(0.48);
  });
  it("finds the price for a target cost share ($12 at 45% = $26.67)", () => {
    expect(priceForCostPct(dollars(12), 0.45)).toBe(2667);
  });
});

describe("change order commission (real Jobber examples)", () => {
  it("Vandenberg driveway: 45% cost -> 15% (10% now + 5% month-end bonus)", () => {
    const r = changeOrderCommission(co(19840, 9000));
    expect(r.totalRate).toBeCloseTo(0.15);
    expect(r.immediate).toBe(dollars(1984));
    expect(r.monthEndBonus).toBe(dollars(992));
  });
  it("Meussner drainage: exactly 50% cost -> 15%", () => {
    expect(changeOrderCommission(co(675, 337.5)).total).toBe(dollars(101.25));
  });
  it("exactly 52% cost drops to the 10% tier", () => {
    expect(changeOrderCommission(co(1000, 520)).totalRate).toBeCloseTo(0.1);
  });
  it("Mouriski lighting: 59.4% cost -> 10% = $400", () => {
    expect(changeOrderCommission(co(4000, 2375)).total).toBe(dollars(400));
  });
  it("61.5% and exactly 62% cost still earn 10%", () => {
    expect(changeOrderCommission(co(1000, 615)).totalRate).toBeCloseTo(0.1);
    expect(changeOrderCommission(co(1000, 620)).totalRate).toBeCloseTo(0.1);
    expect(ownerReviewFlags(co(1000, 620)).flagged).toBe(false);
  });
  it("62.5% cost earns nothing and flags the owner", () => {
    expect(changeOrderCommission(co(1000, 625)).eligible).toBe(false);
    expect(ownerReviewFlags(co(1000, 625)).flagged).toBe(true);
  });
  it("Mouriski extra plants: 88% cost -> no commission, owner flagged", () => {
    const c = co(1582, 1400);
    expect(changeOrderCommission(c).eligible).toBe(false);
    expect(ownerReviewFlags(c).flagged).toBe(true);
  });
  it("Scott Armstrong earns 25% (20 + 5) under 52%", () => {
    const r = changeOrderCommission(co(1000, 450), SCOTT_ARMSTRONG_CO_TIERS);
    expect(r.immediate).toBe(dollars(200));
    expect(r.monthEndBonus).toBe(dollars(50));
  });
  it("a low (but present) cost still earns the top tier", () => {
    expect(changeOrderCommission(co(1000, 100)).totalRate).toBeCloseTo(0.15);
  });
  it("credits, missing cost and internal earn nothing", () => {
    expect(changeOrderCommission(co(-300, -150)).eligible).toBe(false);
    expect(changeOrderCommission(co(1000, 0)).eligible).toBe(false);
    expect(changeOrderCommission(co(1000, 400, "internal")).eligible).toBe(false);
  });
  it("internal change orders are flagged for the owner", () => {
    expect(ownerReviewFlags(co(1000, 400, "internal")).reasons[0]).toMatch(/Absorbed/);
  });
  it("hints how much to raise the price to reach the 15% tier", () => {
    const hint = nextTierHint(co(4000, 2375))!;
    expect(hint.toRate).toBeCloseTo(0.15);
    const newPrice = dollars(4000) + hint.raisePriceBy;
    expect(dollars(2375) / newPrice).toBeLessThan(0.52);
    expect(dollars(2375) / (newPrice - 1)).toBeGreaterThanOrEqual(0.52);
  });
});

describe("sales commission", () => {
  it("8% split in halves at first non-deposit payment and completion", () => {
    const ev = salesCommission(dollars(40000), 0.45);
    expect(ev.map((e) => e.trigger)).toEqual(["first_non_deposit_payment", "completion_payment"]);
    expect(ev.map((e) => e.amount)).toEqual([dollars(1600), dollars(1600)]);
  });
  it("jobs over $50k are paid in thirds", () => {
    const ev = salesCommission(dollars(60000), 0.45);
    expect(ev).toHaveLength(3);
    expect(ev.reduce((a, e) => a + e.amount, 0)).toBe(dollars(4800));
  });
  it("Erik Peri at 9%, Mark Chester at 0%", () => {
    expect(salesCommission(dollars(10000), 0.4, { ...DEFAULT_SALES_SETTINGS, rate: 0.09 })[0]!.amount).toBe(dollars(450));
    expect(salesCommission(dollars(10000), 0.4, { ...DEFAULT_SALES_SETTINGS, rate: 0 })).toEqual([]);
  });
  it("docks the payout when job cost is over 60%", () => {
    const ev = salesCommission(dollars(10000), 0.65, { ...DEFAULT_SALES_SETTINGS, dockPct: 0.25 });
    expect(ev.reduce((a, e) => a + e.amount, 0)).toBe(dollars(600));
  });
  it("midpoint milestone = where half the contract is reached", () => {
    // Demo 10k, Concrete 15k, Plants 7k, Sod 5k, Completion 3k = 40k; half reached at Concrete
    expect(midpointMilestoneIndex([10000, 15000, 7000, 5000, 3000].map(dollars))).toBe(1);
  });
});

describe("PM and design payouts", () => {
  it("PM 4.5% = 1.75 / 1.75 / 1", () => {
    expect(pmCommission(dollars(40000)).map((e) => e.amount)).toEqual([dollars(700), dollars(700), dollars(400)]);
  });
  it("design: designer 60%, salesperson 20%, half at concept and final", () => {
    const ev = designCommission(dollars(3000));
    expect(ev.filter((e) => e.role === "designer").map((e) => e.amount)).toEqual([dollars(900), dollars(900)]);
    expect(ev.filter((e) => e.role === "salesperson").map((e) => e.amount)).toEqual([dollars(300), dollars(300)]);
  });
  it("additional design 60%, planting plan $350 flat", () => {
    expect(additionalDesignPayout(dollars(500)).amount).toBe(dollars(300));
    expect(plantingPlanPayout().amount).toBe(dollars(350));
  });
});

describe("sub contracts from the sold quote", () => {
  const lines: PricedLine[] = [
    { id: "pv", description: "Pavers", quantity: 450, unit: "sqft", unitCost: dollars(12), unitPrice: dollars(25), trade: "pavers" },
    { id: "cc", description: "Concrete", quantity: 300, unit: "sqft", unitCost: dollars(10), unitPrice: dollars(20), trade: "concrete" },
    { id: "sd", description: "Sod", quantity: 1200, unit: "sqft", unitCost: dollars(1.5), unitPrice: dollars(3.25), trade: "sod" },
  ];
  const milestones = [
    { id: "m1", name: "Concrete Pour", amount: dollars(15000), lineIds: ["cc", "pv"] },
    { id: "m2", name: "Completion", amount: dollars(3000), lineIds: [] },
  ];
  it("builds one contract per sub at cost, hides client price, maps milestones", () => {
    const drafts = buildSubContracts(lines, { pv: "subA", cc: "subA", sd: "subB" }, milestones);
    const a = drafts.find((d) => d.subcontractorId === "subA")!;
    const b = drafts.find((d) => d.subcontractorId === "subB")!;
    expect(a.total).toBe(dollars(5400 + 3000));
    expect(a.lines.every((l) => l.unitPrice === 0)).toBe(true);
    expect(a.milestones).toEqual([{ milestoneId: "m1", name: "Concrete Pour", amount: dollars(8400) }]);
    expect(b.milestones).toEqual([{ milestoneId: "m2", name: "Completion", amount: dollars(1800) }]);
  });
  it("lists sold work nobody is contracted for", () => {
    expect(unassignedLines(lines, { pv: "subA" }).map((l) => l.id)).toEqual(["cc", "sd"]);
  });
});

describe("project ledger", () => {
  it("matches the example in the process notes", () => {
    const l = projectLedger(
      { original: dollars(40000), approvedChangeOrders: [dollars(3200)], payments: [dollars(25000)] },
      {
        subA: { original: dollars(14000), approvedChangeOrders: [dollars(1500)], payments: [dollars(9000)] },
        subB: { original: dollars(4500), approvedChangeOrders: [dollars(-300)], payments: [] },
      },
    );
    expect(l.client.balance).toBe(dollars(18200));
    expect(l.subs.subA!.balance).toBe(dollars(6500));
    expect(l.subs.subB!.revised).toBe(dollars(4200));
    expect(l.grossProfit).toBe(dollars(43200 - 15500 - 4200));
  });
  it("CSLB deposit: 10% capped at $1,000", () => {
    expect(cslbMaxDeposit(dollars(8000))).toBe(dollars(800));
    expect(cslbMaxDeposit(dollars(40000))).toBe(dollars(1000));
  });
});
