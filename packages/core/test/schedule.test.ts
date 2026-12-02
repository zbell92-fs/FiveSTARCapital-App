import { describe, expect, it } from "vitest";
import { addWorkdays, draftTimeline, onWorkday, shiftFrom, workdaysBetween, completionDate } from "../src/index";

describe("workdays", () => {
  it("skips weekends", () => {
    expect(onWorkday("2026-12-05")).toBe("2026-12-07"); // Sat -> Mon
    expect(addWorkdays("2026-12-04", 1)).toBe("2026-12-07"); // Fri + 1 -> Mon
    expect(addWorkdays("2026-12-07", -1)).toBe("2026-12-04");
    expect(workdaysBetween("2026-12-04", "2026-12-08")).toBe(2);
    expect(workdaysBetween("2026-12-08", "2026-12-04")).toBe(-2);
  });
});

describe("draftTimeline", () => {
  // 600 sqft demo @1000/day, 300 sqft concrete @300/day, 450 sqft pavers @150/day, 1200 sqft sod @2000/day
  const items = [
    { trade: "sod", quantity: 1200, productionPerDay: 2000, subId: "dss" },
    { trade: "pavers", quantity: 450, productionPerDay: 150, subId: "wcp" },
    { trade: "concrete", quantity: 300, productionPerDay: 300, subId: "wcp" },
    { trade: "demo", quantity: 600, productionPerDay: 1000, subId: "wcp" },
  ];
  const t = draftTimeline("2026-12-07", items); // Monday

  it("orders phases demo -> concrete -> pavers -> sod", () => {
    expect(t.map((p) => p.name)).toEqual(["Demo", "Concrete", "Pavers", "Sod"]);
  });
  it("sizes from production rates and waits for concrete to cure", () => {
    expect(t[0]).toMatchObject({ start: "2026-12-07", end: "2026-12-07", days: 1 });
    expect(t[1]).toMatchObject({ start: "2026-12-08", end: "2026-12-08", days: 1 });
    // 3 workday cure after Tue -> pavers start Mon 14th, 3 days -> Wed 16th
    expect(t[2]).toMatchObject({ start: "2026-12-14", end: "2026-12-16", days: 3 });
    expect(t[3]).toMatchObject({ start: "2026-12-17", end: "2026-12-17" });
    expect(completionDate(t)).toBe("2026-12-17");
  });
  it("moving a phase shifts it and everything after, not before", () => {
    const moved = shiftFrom(t, 2, "2026-12-16"); // pavers slip 2 workdays (rain)
    expect(moved[1]).toEqual(t[1]);
    expect(moved[2]).toMatchObject({ start: "2026-12-16", end: "2026-12-18" });
    expect(moved[3]).toMatchObject({ start: "2026-12-21", end: "2026-12-21" }); // over the weekend
  });
});
