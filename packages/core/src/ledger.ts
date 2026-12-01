import { type Cents, sum } from "./money.js";

/**
 * One project's money picture, for the client and for each sub.
 * Original contract + approved change orders = revised total; minus paid = balance.
 */
export interface LedgerParty {
  original: Cents;
  approvedChangeOrders: Cents[]; // positive adds, negative credits
  payments: Cents[];
}

export interface LedgerRow {
  original: Cents;
  changeOrders: Cents;
  revised: Cents;
  paid: Cents;
  balance: Cents;
}

export function ledgerRow(p: LedgerParty): LedgerRow {
  const changeOrders = sum(p.approvedChangeOrders);
  const revised = p.original + changeOrders;
  const paid = sum(p.payments);
  return { original: p.original, changeOrders, revised, paid, balance: revised - paid };
}

export interface ProjectLedger {
  client: LedgerRow;
  subs: Record<string, LedgerRow>;
  /** Client revised total minus all subs' revised totals. */
  grossProfit: Cents;
  costPct: number | null;
}

export function projectLedger(client: LedgerParty, subs: Record<string, LedgerParty>): ProjectLedger {
  const clientRow = ledgerRow(client);
  const subRows = Object.fromEntries(Object.entries(subs).map(([id, p]) => [id, ledgerRow(p)]));
  const subCost = sum(Object.values(subRows).map((r) => r.revised));
  return {
    client: clientRow,
    subs: subRows,
    grossProfit: clientRow.revised - subCost,
    costPct: clientRow.revised === 0 ? null : subCost / clientRow.revised,
  };
}

/** CSLB: home improvement deposit is 10% of the contract, not to exceed $1,000. */
export const cslbMaxDeposit = (contractPrice: Cents): Cents => Math.min(Math.round(contractPrice * 0.1), 1_000_00);
