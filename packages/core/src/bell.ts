// Bell Landscape payback ledger (Zachary Bell only; Tim and Zach see it).
// Bell Landscape pays Zach's salary and car payment; his Capital and FiveSTAR commissions pay it back one quarter at a time.
//   - The whole quarter of salary + car (3 months, fewer in the starting quarter) comes off on the first day of the quarter.
//   - Every commission payment marked paid (dated on or after the start date) goes against it on its paid date.
//   - A bonus check paid to Zach reduces the balance; a correction adds to what he has paid back (minus = extra money paid to him).
//   - Whatever he is ahead at the end of a quarter is the quarterly bonus; a shortfall carries into the next quarter.
// Same rules as the "Bell Landscape" tab of the old commission tracker. All amounts in cents; dates are YYYY-MM-DD.

export interface BellSettings { salaryCents: number; carCents: number; start: string }
export interface BellPayment { id: string; date: string; label: string; company: string; amount: number; check?: string | null; counts: boolean }
export interface BellManual { id: string; date: string; kind: "bonus" | "adjust"; amount: number; note?: string | null }
export type BellRowKind = "charge" | "pay" | "adjust" | "bonus";
export interface BellRow { id: string; date: string; kind: BellRowKind; label: string; company?: string; check?: string | null; amount: number; balance: number; counts: boolean; manual: boolean }
export interface BellQuarter { quarter: string; label: string; charged: number; paidBack: number; bonusPaid: number; endBalance: number; current: boolean; note: string }
export interface BellCheck { check: string; companies: string[]; firstDate: string; count: number; total: number }
export interface BellLedger {
  rows: BellRow[]; quarters: BellQuarter[]; checks: BellCheck[];
  balance: number;            // negative = still owed to Bell Landscape, positive = ahead (bonus so far)
  owedNow: number;            // commissions earned but not paid yet
  projected: number;          // balance + owedNow
  thisQuarterCharge: number;
}

export const quarterOf = (iso: string) => `${iso.slice(0, 4)} Q${Math.floor((Number(iso.slice(5, 7)) - 1) / 3) + 1}`;
export const quarterLabel = (q: string) => { const [y, n] = q.split(" Q"); return `${["Jan–Mar", "Apr–Jun", "Jul–Sep", "Oct–Dec"][Number(n) - 1]} ${y}`; };
const quarterEnd = (q: string) => { const [y, n] = q.split(" Q"); return `${y}-${["03-31", "06-30", "09-30", "12-31"][Number(n) - 1]}`; };
const addMonths = (ym: string, k: number) => { let y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7)) + k; while (m > 12) { m -= 12; y++; } return `${y}-${String(m).padStart(2, "0")}`; };
const ORDER: Record<BellRowKind, number> = { charge: 0, pay: 1, adjust: 2, bonus: 3 };

export function bellLedger(set: BellSettings, payments: BellPayment[], manual: BellManual[], today: string, owedNow = 0): BellLedger {
  const perMonth = (set.salaryCents || 0) + (set.carCents || 0);
  const rows: Omit<BellRow, "balance">[] = [];

  // One charge per quarter from the start month through today.
  const firstMonth: Record<string, string> = {};
  for (let ym = set.start.slice(0, 7); `${ym}-01` <= today; ym = addMonths(ym, 1)) { const q = quarterOf(`${ym}-01`); if (!firstMonth[q]) firstMonth[q] = ym; }
  for (const [q, first] of Object.entries(firstMonth)) {
    let n = 0; for (let ym = first; `${ym}-01` <= quarterEnd(q); ym = addMonths(ym, 1)) n++;
    const d = `${first}-01`;
    rows.push({ id: `charge-${q}`, date: d < set.start ? set.start : d, kind: "charge", label: `Salary + car payment for ${quarterLabel(q)}${n < 3 ? ` (${n} month${n === 1 ? "" : "s"})` : ""}`, amount: -perMonth * n, counts: true, manual: false });
  }
  for (const p of payments) {
    if (p.date < set.start || p.amount === 0) continue;
    rows.push({ id: p.id, date: p.date, kind: "pay", label: p.label, company: p.company, check: p.check ?? null, amount: p.amount, counts: p.counts, manual: false });
  }
  for (const m of manual) {
    rows.push({ id: m.id, date: m.date, kind: m.kind, label: m.note || (m.kind === "bonus" ? "Bonus check paid to Zach" : "Correction"), amount: m.kind === "bonus" ? -Math.abs(m.amount) : m.amount, counts: true, manual: true });
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || ORDER[a.kind] - ORDER[b.kind]);
  let bal = 0;
  const out: BellRow[] = rows.map((r) => { if (r.counts) bal += r.amount; return { ...r, balance: bal }; });

  const nowQ = quarterOf(today);
  const projected = bal + owedNow;
  const Q: Record<string, { charged: number; paidBack: number; bonusPaid: number; endBalance: number }> = {};
  for (const r of out) {
    const x = (Q[quarterOf(r.date)] ??= { charged: 0, paidBack: 0, bonusPaid: 0, endBalance: 0 });
    if (!r.counts) continue;
    if (r.kind === "charge") x.charged -= r.amount; else if (r.kind === "bonus") x.bonusPaid -= r.amount; else x.paidBack += r.amount;
    x.endBalance = r.balance;
  }
  // A quarter with no rows yet keeps the balance carried in.
  let carried = 0;
  const qs = Object.keys(Q).sort();
  if (!Q[nowQ]) { qs.push(nowQ); Q[nowQ] = { charged: 0, paidBack: 0, bonusPaid: 0, endBalance: bal }; }
  const quarters: BellQuarter[] = qs.sort().map((q) => {
    const x = Q[q]; const current = q === nowQ;
    if (!x.charged && !x.paidBack && !x.bonusPaid) x.endBalance = current ? bal : carried;
    carried = x.endBalance;
    const note = current ? (projected < 0 ? "short" : "bonus") : x.endBalance > 0 && !x.bonusPaid ? "bonus due" : "";
    return { quarter: q, label: quarterLabel(q), ...x, current, note };
  }).reverse();

  const G: Record<string, BellCheck> = {};
  for (const r of out) {
    if (r.kind !== "pay" || !r.counts) continue;
    const k = (r.check ?? "").trim();
    const g = (G[k] ??= { check: k, companies: [], firstDate: r.date, count: 0, total: 0 });
    g.count++; g.total += r.amount; if (r.date < g.firstDate) g.firstDate = r.date;
    if (r.company && !g.companies.includes(r.company)) g.companies.push(r.company);
  }
  const checks = Object.values(G).sort((a, b) => Number(a.check === "") - Number(b.check === "") || b.firstDate.localeCompare(a.firstDate));
  const thisQuarterCharge = -out.filter((r) => r.kind === "charge" && quarterOf(r.date) === nowQ).reduce((t, r) => t + r.amount, 0);
  return { rows: out, quarters, checks, balance: bal, owedNow, projected, thisQuarterCharge };
}
