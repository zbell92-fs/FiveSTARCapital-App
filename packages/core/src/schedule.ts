/**
 * Auto-timeline: once a start date is set, draft the job's phases from what was sold.
 * Phases run in a standard trade order, each sized from the price book's production rate
 * (units per crew-day), on workdays only (Mon–Fri). The PM can then drag phases around;
 * moving one phase shifts every phase after it by the same number of workdays.
 */

/** ISO date "YYYY-MM-DD". */
export type ISODate = string;

const parse = (d: ISODate) => new Date(`${d}T12:00:00Z`);
const fmt = (d: Date): ISODate => d.toISOString().slice(0, 10);
const isWeekend = (d: Date) => d.getUTCDay() === 0 || d.getUTCDay() === 6;

/** Next workday on or after the date. */
export function onWorkday(date: ISODate): ISODate {
  const d = parse(date);
  while (isWeekend(d)) d.setUTCDate(d.getUTCDate() + 1);
  return fmt(d);
}

/** Add (or subtract) workdays, skipping weekends. */
export function addWorkdays(date: ISODate, days: number): ISODate {
  const d = parse(onWorkday(date));
  const step = days >= 0 ? 1 : -1;
  let left = Math.abs(days);
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + step);
    if (!isWeekend(d)) left--;
  }
  return fmt(d);
}

/** Workdays from a to b (positive when b is later). */
export function workdaysBetween(a: ISODate, b: ISODate): number {
  const start = parse(onWorkday(a));
  const end = parse(onWorkday(b));
  const step = end >= start ? 1 : -1;
  let n = 0;
  const d = new Date(start);
  while (fmt(d) !== fmt(end)) {
    d.setUTCDate(d.getUTCDate() + step);
    if (!isWeekend(d)) n += step;
  }
  return n;
}

/** Standard order trades happen in on a landscape job, with waiting time after some (e.g. concrete cure). */
export const TRADE_ORDER: { trade: string; label: string; lagDays: number }[] = [
  { trade: "demo", label: "Demo", lagDays: 0 },
  { trade: "grading", label: "Grading", lagDays: 0 },
  { trade: "drainage", label: "Drainage", lagDays: 0 },
  { trade: "concrete", label: "Concrete", lagDays: 3 }, // cure before anything goes on it
  { trade: "pavers", label: "Pavers", lagDays: 0 },
  { trade: "patio-covers", label: "Patio cover", lagDays: 0 },
  { trade: "irrigation", label: "Irrigation", lagDays: 0 },
  { trade: "lighting", label: "Lighting", lagDays: 0 },
  { trade: "planting", label: "Planting", lagDays: 0 },
  { trade: "sod", label: "Sod", lagDays: 0 },
];

export interface WorkItem {
  trade?: string;
  quantity: number;
  /** Units a crew finishes per day (from the price book). Missing = 1 day. */
  productionPerDay?: number;
  subId?: string;
}

export interface Phase {
  name: string;
  trade: string;
  subId?: string;
  start: ISODate;
  end: ISODate; // inclusive
  days: number;
}

export function draftTimeline(start: ISODate, items: WorkItem[]): Phase[] {
  // Group sold work by trade (and sub), adding up the crew-days.
  const groups = new Map<string, { trade: string; subId?: string; days: number }>();
  for (const it of items) {
    const trade = it.trade ?? "other";
    const k = `${trade}|${it.subId ?? ""}`;
    const days = it.productionPerDay && it.productionPerDay > 0 ? Math.abs(it.quantity) / it.productionPerDay : 1;
    const g = groups.get(k) ?? { trade, subId: it.subId, days: 0 };
    g.days += days;
    groups.set(k, g);
  }
  const rank = (t: string) => { const i = TRADE_ORDER.findIndex((x) => x.trade === t); return i < 0 ? TRADE_ORDER.length : i; };
  const ordered = [...groups.values()].sort((a, b) => rank(a.trade) - rank(b.trade));

  const phases: Phase[] = [];
  let cursor = onWorkday(start);
  for (const g of ordered) {
    const days = Math.max(1, Math.ceil(g.days - 1e-9));
    const end = addWorkdays(cursor, days - 1);
    const info = TRADE_ORDER.find((x) => x.trade === g.trade);
    phases.push({ name: info?.label ?? g.trade.replace(/(^|-)\w/g, (m) => m.replace("-", " ").toUpperCase()), trade: g.trade, subId: g.subId, start: cursor, end, days });
    cursor = addWorkdays(end, 1 + (info?.lagDays ?? 0));
  }
  return phases;
}

/**
 * Move one phase to a new start date. That phase and every phase after it shift by the same
 * number of workdays; earlier phases stay put. Durations never change.
 */
export function shiftFrom<T extends { start: ISODate; end: ISODate }>(phases: T[], index: number, newStart: ISODate): T[] {
  const target = phases[index];
  if (!target) return phases;
  const delta = workdaysBetween(target.start, onWorkday(newStart));
  return phases.map((p, i) => (i < index ? p : { ...p, start: addWorkdays(p.start, delta), end: addWorkdays(p.end, delta) }));
}

/** Projected completion = the last phase's end. */
export const completionDate = (phases: { end: ISODate }[]): ISODate | undefined =>
  phases.reduce<ISODate | undefined>((a, p) => (!a || p.end > a ? p.end : a), undefined);
