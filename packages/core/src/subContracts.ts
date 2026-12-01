import { type Cents, sum } from "./money.js";
import { type PricedLine, activeLines, lineCost } from "./lines.js";

export interface Milestone {
  id: string;
  name: string; // Demo, Concrete Pour, Plant Delivery, Sod Install, Completion
  amount: Cents; // what the client pays at this milestone
  /** Quote line ids whose work is paid at this milestone. */
  lineIds: string[];
}

export interface SubContractDraft {
  subcontractorId: string;
  lines: PricedLine[];
  total: Cents; // at cost
  milestones: { milestoneId: string; name: string; amount: Cents }[];
}

/**
 * Build one sub contract per assigned subcontractor from the sold quote.
 * Each line is assigned to a sub (usually by trade). The sub is paid the
 * price book COST; they never see the client price.
 *
 * Sub milestones mirror the client's milestones: each sub is paid for their
 * lines tied to that milestone. Lines not tied to any milestone are paid at
 * the last milestone (completion). The office can override afterwards.
 */
export function buildSubContracts(
  quoteLines: PricedLine[],
  assignments: Record<string, string>, // lineId -> subcontractorId
  milestones: Milestone[],
): SubContractDraft[] {
  const bySub = new Map<string, PricedLine[]>();
  for (const line of activeLines(quoteLines)) {
    const subId = assignments[line.id];
    if (!subId) continue;
    bySub.set(subId, [...(bySub.get(subId) ?? []), line]);
  }
  const last = milestones[milestones.length - 1];
  const lineMilestone = new Map<string, string>();
  for (const m of milestones) for (const id of m.lineIds) lineMilestone.set(id, m.id);

  return [...bySub.entries()].map(([subcontractorId, lines]) => {
    const amounts = new Map<string, Cents>();
    for (const line of lines) {
      const mId = lineMilestone.get(line.id) ?? last?.id;
      if (!mId) continue;
      amounts.set(mId, (amounts.get(mId) ?? 0) + lineCost(line));
    }
    return {
      subcontractorId,
      lines: lines.map((l) => ({ ...l, unitPrice: 0 })), // strip client price from the sub's copy
      total: sum(lines.map(lineCost)),
      milestones: milestones
        .filter((m) => amounts.has(m.id))
        .map((m) => ({ milestoneId: m.id, name: m.name, amount: amounts.get(m.id)! })),
    };
  });
}

/** Unassigned sold lines: work nobody has been contracted to do yet. */
export const unassignedLines = (quoteLines: PricedLine[], assignments: Record<string, string>) =>
  activeLines(quoteLines).filter((l) => !assignments[l.id]);
