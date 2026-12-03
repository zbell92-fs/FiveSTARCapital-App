import { describe, it, expect } from "vitest";
import { bellLedger, quarterOf } from "../src/bell";

const set = { salaryCents: 500000, carCents: 50000, start: "2026-10-01" };
const pay = (id: string, date: string, amount: number, extra: Partial<{ check: string; counts: boolean; company: string }> = {}) =>
  ({ id, date, label: id, company: extra.company ?? "FiveSTAR Landscape", amount, check: extra.check ?? null, counts: extra.counts ?? true });

describe("Bell Landscape ledger", () => {
  it("charges the whole quarter of salary + car on the first day", () => {
    const l = bellLedger(set, [], [], "2026-10-15");
    expect(l.rows).toHaveLength(1);
    expect(l.rows[0].amount).toBe(-1650000);
    expect(l.balance).toBe(-1650000);
    expect(l.thisQuarterCharge).toBe(1650000);
  });
  it("a mid-quarter start charges only the months left", () => {
    const l = bellLedger({ ...set, start: "2026-11-10" }, [], [], "2026-11-20");
    expect(l.rows[0].amount).toBe(-1100000);
    expect(l.rows[0].date).toBe("2026-11-10");
    expect(l.rows[0].label).toMatch(/2 months/);
  });
  it("paid commissions pay it back; the surplus at quarter end is the bonus and carries", () => {
    const l = bellLedger(set, [pay("a", "2026-11-01", 1000000, { check: "101" }), pay("b", "2026-12-01", 900000, { check: "101" })], [], "2027-01-05");
    const q4 = l.quarters.find((q) => q.quarter === "2026 Q4")!;
    expect(q4.endBalance).toBe(250000);
    expect(q4.note).toBe("bonus due");
    expect(l.balance).toBe(250000 - 1650000); // Q1 charge taken on Jan 1
    expect(l.checks[0]).toMatchObject({ check: "101", count: 2, total: 1900000 });
  });
  it("a bonus paid clears the bonus due; payments before the start or unticked don't count", () => {
    const l = bellLedger(set, [pay("a", "2026-11-01", 2000000), pay("old", "2026-09-01", 99999), pay("x", "2026-11-02", 50000, { counts: false })],
      [{ id: "m", date: "2026-12-31", kind: "bonus", amount: 350000 }], "2026-12-31");
    expect(l.rows.find((r) => r.id === "old")).toBeUndefined();
    expect(l.balance).toBe(0);
    expect(l.quarters[0].bonusPaid).toBe(350000);
  });
  it("projected adds what is owed now", () => {
    const l = bellLedger(set, [], [{ id: "c", date: "2026-10-02", kind: "adjust", amount: 100000 }], "2026-10-20", 2000000);
    expect(l.projected).toBe(-1650000 + 100000 + 2000000);
    expect(l.quarters[0].note).toBe("bonus");
  });
  it("quarterOf", () => { expect(quarterOf("2027-04-01")).toBe("2027 Q2"); });
});
