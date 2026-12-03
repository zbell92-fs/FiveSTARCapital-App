// Data for the menu list pages: Schedule, Clients, Tasks and Invoices. Everything is read through row-level security
// (salespeople see only their own jobs, PMs their company, office everything), one company at a time.
import { supabase } from "./supabase";
import type { CompanySlug } from "./sampleData";
import type { TaskView } from "./data";

type Row = Record<string, any>;
const must = <T,>(r: { data: T; error: any }): T => { if (r.error) throw new Error(r.error.message); return r.data; };

const companyIds = new Map<CompanySlug, string>();
export async function companyId(slug: CompanySlug): Promise<string> {
  if (!companyIds.has(slug)) companyIds.set(slug, (must(await supabase.from("companies").select("id").eq("slug", slug).single()) as Row).id);
  return companyIds.get(slug)!;
}

/** Local calendar day "YYYY-MM-DD". */
export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const todayKey = () => dayKey(new Date());

// ------------------------------------------------------------------ schedule

export type CalKind = "install" | "start" | "job_walk" | "inspection" | "consult";
export interface CalItem {
  id: string;
  kind: CalKind;
  company: CompanySlug;
  title: string;      // what
  client: string;
  projectId?: string;
  projectName?: string;
  startDay: string;   // YYYY-MM-DD (local)
  endDay: string;     // inclusive
  at?: string;        // ISO time for timed items (job walks, consultations)
  people: { id: string; name: string }[]; // salesperson / PM on timed items
  subId?: string;
  sub?: string;       // sub company name (staff only, through RLS)
  done?: boolean;
  detail?: string;
}

/** Everything on the calendar between two days (inclusive), for every company the person can see.
 *  The page shows one company; the others are only used to spot double-booking (e.g. Mark sells for both). */
export async function loadCalendar(fromDay: string, toDay: string): Promise<CalItem[]> {
  const fromIso = new Date(`${fromDay}T00:00:00`).toISOString();
  const toIso = new Date(new Date(`${toDay}T00:00:00`).getTime() + 86400000).toISOString();
  const proj = "id, name, pm_id, salesperson_id, company:companies(slug), client:clients(name)";
  const [sched, projs, insp, leads, people] = await Promise.all([
    supabase.from("schedule_items").select(`id, name, trade, start_date, end_date, done_at, subcontractor_id, sub:subcontractors(company_name), project:projects(${proj})`)
      .lte("start_date", toDay).gte("end_date", fromDay).limit(1000),
    supabase.from("projects").select(`${proj}, status, job_walk_at, start_date`)
      .or(`and(job_walk_at.gte.${fromIso},job_walk_at.lt.${toIso}),and(start_date.gte.${fromDay},start_date.lte.${toDay})`).limit(1000),
    supabase.from("inspections").select(`id, name, scheduled_for, result, permit:permits(kind, project:projects(${proj}))`)
      .gte("scheduled_for", fromDay).lte("scheduled_for", toDay).limit(500),
    supabase.from("leads").select("id, status, client_name, consult_at, salesperson_id, project_id, services_wanted, company:companies(slug), client:clients(name)")
      .gte("consult_at", fromIso).lt("consult_at", toIso).neq("status", "lost").limit(500),
    supabase.from("profiles").select("id, full_name"),
  ]);
  const names = new Map((must(people) as Row[]).map((p) => [p.id as string, p.full_name as string]));
  const who = (...ids: (string | null | undefined)[]) => [...new Set(ids.filter(Boolean) as string[])].map((id) => ({ id, name: names.get(id) ?? "" }));
  const slug = (r?: Row) => (r?.company?.slug ?? "fivestar") as CompanySlug;
  const out: CalItem[] = [];
  for (const r of must(sched) as Row[]) {
    if (!r.project) continue;
    out.push({ id: `s-${r.id}`, kind: "install", company: slug(r.project), title: r.name, client: r.project.client?.name ?? "", projectId: r.project.id,
      projectName: r.project.name, startDay: r.start_date, endDay: r.end_date, people: [], subId: r.subcontractor_id ?? undefined,
      sub: r.sub?.company_name ?? undefined, done: !!r.done_at, detail: r.trade ?? undefined });
  }
  for (const p of must(projs) as Row[]) {
    if (p.job_walk_at && p.job_walk_at >= fromIso && p.job_walk_at < toIso) {
      const d = dayKey(new Date(p.job_walk_at));
      out.push({ id: `w-${p.id}`, kind: "job_walk", company: slug(p), title: "Job walk", client: p.client?.name ?? "", projectId: p.id, projectName: p.name,
        startDay: d, endDay: d, at: p.job_walk_at, people: who(p.pm_id, p.salesperson_id) });
    }
    if (p.start_date && p.start_date >= fromDay && p.start_date <= toDay) {
      out.push({ id: `st-${p.id}`, kind: "start", company: slug(p), title: "Project start", client: p.client?.name ?? "", projectId: p.id, projectName: p.name,
        startDay: p.start_date, endDay: p.start_date, people: [] });
    }
  }
  for (const i of must(insp) as Row[]) {
    const p = i.permit?.project;
    if (!p) continue;
    out.push({ id: `i-${i.id}`, kind: "inspection", company: slug(p), title: `${i.name} inspection`, client: p.client?.name ?? "", projectId: p.id,
      projectName: p.name, startDay: i.scheduled_for, endDay: i.scheduled_for, people: [], done: !!i.result,
      detail: i.result ? `${i.result}` : `${i.permit.kind} permit` });
  }
  for (const l of must(leads) as Row[]) {
    const d = dayKey(new Date(l.consult_at));
    out.push({ id: `c-${l.id}`, kind: "consult", company: slug(l), title: "Consultation", client: l.client?.name ?? l.client_name ?? "New lead",
      projectId: l.project_id ?? undefined, startDay: d, endDay: d, at: l.consult_at, people: who(l.salesperson_id), detail: l.services_wanted ?? undefined });
  }
  return out;
}

/** Double-booking: the same sub on overlapping work at two different jobs, or the same person on two timed
 *  appointments (consultations, job walks) less than two hours apart. Returns item id -> warning text. */
export function findConflicts(items: CalItem[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const add = (id: string, text: string) => { const l = out.get(id) ?? []; if (!l.includes(text)) l.push(text); out.set(id, l); };
  const subs = items.filter((i) => i.kind === "install" && i.subId && !i.done);
  for (let a = 0; a < subs.length; a++) for (let b = a + 1; b < subs.length; b++) {
    const x = subs[a]!, y = subs[b]!;
    if (x.subId === y.subId && x.projectId !== y.projectId && x.startDay <= y.endDay && y.startDay <= x.endDay) {
      add(x.id, `${x.sub ?? "Sub"} also at ${y.client || "another job"}`);
      add(y.id, `${y.sub ?? "Sub"} also at ${x.client || "another job"}`);
    }
  }
  const timed = items.filter((i) => i.at);
  for (let a = 0; a < timed.length; a++) for (let b = a + 1; b < timed.length; b++) {
    const x = timed[a]!, y = timed[b]!;
    if (Math.abs(new Date(x.at!).getTime() - new Date(y.at!).getTime()) >= 2 * 3600000) continue;
    for (const p of x.people) if (y.people.some((q) => q.id === p.id)) {
      add(x.id, `${p.name} also has ${y.title.toLowerCase()} · ${y.client}`);
      add(y.id, `${p.name} also has ${x.title.toLowerCase()} · ${x.client}`);
    }
  }
  return out;
}

// ------------------------------------------------------------------ clients

export interface ClientLead { id: string; status: string; source: string; services?: string; consultAt?: string; createdAt: string; projectId?: string; salesperson?: string }
export interface ClientQuote { id: string; projectId: string; project: string; kind: string; status: string; version: number; sentAt?: string; createdAt: string; price: number }
export interface ClientProject { id: string; name: string; status: string; createdAt: string; contract: number; salesperson?: string; pm?: string }
export interface ClientRow { id: string; name: string; email?: string; phone?: string; city: string; leads: ClientLead[]; quotes: ClientQuote[]; projects: ClientProject[] }

export async function loadCompanyClients(slug: CompanySlug): Promise<ClientRow[]> {
  const rows = must(await supabase.rpc("company_clients", { p_company: await companyId(slug) })) as Row[];
  return (rows ?? []).map((c) => ({
    id: c.id, name: c.name, email: c.email ?? undefined, phone: c.phone ?? undefined, city: c.city ?? "",
    leads: (c.leads ?? []).map((l: Row) => ({ id: l.id, status: l.status, source: l.source, services: l.services ?? undefined, consultAt: l.consult_at ?? undefined,
      createdAt: l.created_at, projectId: l.project_id ?? undefined, salesperson: l.salesperson ?? undefined })),
    quotes: (c.quotes ?? []).map((q: Row) => ({ id: q.id, projectId: q.project_id, project: q.project, kind: q.kind, status: q.status, version: q.version,
      sentAt: q.sent_at ?? undefined, createdAt: q.created_at, price: Number(q.price) })),
    projects: (c.projects ?? []).map((p: Row) => ({ id: p.id, name: p.name, status: p.status, createdAt: p.created_at, contract: Number(p.contract),
      salesperson: p.salesperson ?? undefined, pm: p.pm ?? undefined })),
  }));
}

// ------------------------------------------------------------------ tasks

export interface CompanyTask extends TaskView { createdByName?: string; client?: string; projectName?: string }
export interface ProjectPick { id: string; client: string; name: string }

/** Tasks the person can see (their own, ones they created; admins all) that belong to this company: the task's company or
 *  its project's company. Tasks with neither (e.g. sub compliance reminders) show under both companies. */
export async function loadCompanyTasks(slug: CompanySlug, includeDone: boolean): Promise<CompanyTask[]> {
  const cid = await companyId(slug);
  let q = supabase.from("tasks")
    .select(`id, title, notes, due_date, status, source, project_id, assignee_id, created_by, company_id, done_at,
      assignee:profiles!tasks_assignee_id_fkey(full_name), creator:profiles!tasks_created_by_fkey(full_name),
      project:projects(name, company_id, client:clients(name))`)
    .order("due_date", { ascending: true, nullsFirst: false }).limit(1000);
  if (!includeDone) q = q.eq("status", "open");
  else q = q.or(`status.eq.open,done_at.gte.${new Date(Date.now() - 60 * 86400000).toISOString()}`); // done in the last 60 days
  const rows = must(await q) as Row[];
  return rows
    .filter((t) => (t.project?.company_id ?? t.company_id ?? cid) === cid)
    .map((t) => ({
      id: t.id, title: t.title, notes: t.notes ?? undefined, dueDate: t.due_date ?? undefined, status: t.status, source: t.source,
      projectId: t.project_id ?? undefined, assigneeId: t.assignee_id, assignee: t.assignee?.full_name ?? "", createdBy: t.created_by ?? undefined,
      createdByName: t.creator?.full_name ?? undefined, client: t.project?.client?.name ?? undefined, projectName: t.project?.name ?? undefined,
    }));
}

export async function loadProjectPicks(slug: CompanySlug): Promise<ProjectPick[]> {
  const rows = must(await supabase.from("projects").select("id, name, status, client:clients(name)").eq("company_id", await companyId(slug))
    .not("status", "in", "(complete,cancelled)").order("created_at", { ascending: false }).limit(500)) as Row[];
  return rows.map((p) => ({ id: p.id, name: p.name, client: p.client?.name ?? "" }));
}

// ------------------------------------------------------------------ invoices (PRICE only: no cost is ever read here)

export interface InvoiceRow {
  key: string;
  kind: "milestone" | "change_order";
  id: string;
  projectId: string;
  client: string;
  project: string;
  name: string;
  amount: number;
  paid: number;
  status: string;         // milestone status, or "signed" for a change order
  billedAt?: string;      // invoiced_at, or client_signed_at for a change order (paid up front)
  readyAt?: string;
  isDeposit?: boolean;
}
export interface PaymentRow { id: string; projectId: string; client: string; project: string; amount: number; method: string; receivedAt: string; what: string }
export interface InvoiceData { open: InvoiceRow[]; payments: PaymentRow[] }

const chunks = <T,>(xs: T[], n = 80): T[][] => { const out: T[][] = []; for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n)); return out; };

/** Milestones that are ready or invoiced, client-signed change orders (billed), what has been paid against them, and payments
 *  received since `sinceIso`. */
export async function loadInvoices(slug: CompanySlug, sinceIso: string): Promise<InvoiceData> {
  const cid = await companyId(slug);
  const proj = "project:projects!inner(id, name, company_id, client:clients(name))";
  const [ms, cos, recent] = await Promise.all([
    supabase.from("payment_milestones").select(`id, name, amount, status, is_deposit, invoiced_at, completed_at, sort, ${proj}`)
      .eq("project.company_id", cid).in("status", ["ready", "invoiced"]).limit(2000),
    supabase.from("change_orders").select(`id, number, title, client_signed_at, created_at, ${proj}, change_order_lines(quantity, unit_price)`)
      .eq("project.company_id", cid).eq("type", "client_billed").eq("status", "client_signed").limit(2000),
    supabase.from("client_payments").select(`id, amount, method, received_at, milestone_id, change_order_id, design_stage, design_change_id,
        milestone:payment_milestones(name), co:change_orders(number), ${proj}`)
      .eq("project.company_id", cid).gte("received_at", sinceIso).order("received_at", { ascending: false }).limit(2000),
  ]);
  const msRows = must(ms) as Row[];
  const coRows: Row[] = (must(cos) as Row[]).map((c): Row => ({ ...c,
    price: (c.change_order_lines ?? []).reduce((a: number, l: Row) => a + Math.round(Number(l.quantity) * Number(l.unit_price)), 0) }))
    .filter((c) => c.price > 0);
  const paidBy = new Map<string, number>();
  const tally = async (col: "milestone_id" | "change_order_id", ids: string[]) => {
    for (const part of chunks(ids)) {
      const rows = must(await supabase.from("client_payments").select(`amount, ${col}`).in(col, part)) as Row[];
      for (const r of rows) paidBy.set(r[col], (paidBy.get(r[col]) ?? 0) + Number(r.amount));
    }
  };
  await Promise.all([tally("milestone_id", msRows.map((m) => m.id)), tally("change_order_id", coRows.map((c) => c.id))]);

  const open: InvoiceRow[] = [
    ...msRows.map((m) => ({ key: `m-${m.id}`, kind: "milestone" as const, id: m.id, projectId: m.project.id, client: m.project.client?.name ?? "",
      project: m.project.name, name: m.name, amount: Number(m.amount), paid: paidBy.get(m.id) ?? 0, status: m.status,
      billedAt: m.invoiced_at ?? undefined, readyAt: m.completed_at ?? undefined, isDeposit: m.is_deposit })),
    ...coRows.map((c) => ({ key: `c-${c.id}`, kind: "change_order" as const, id: c.id, projectId: c.project.id, client: c.project.client?.name ?? "",
      project: c.project.name, name: `CO ${c.number}: ${c.title}`, amount: c.price, paid: paidBy.get(c.id) ?? 0, status: "signed",
      billedAt: c.client_signed_at ?? c.created_at })),
  ].filter((r) => r.paid < r.amount);

  const payments = (must(recent) as Row[]).map((p) => ({
    id: p.id, projectId: p.project.id, client: p.project.client?.name ?? "", project: p.project.name, amount: Number(p.amount), method: p.method,
    receivedAt: p.received_at,
    what: p.milestone?.name ?? (p.co ? `CO ${p.co.number}` : p.design_stage ? `Design ${p.design_stage}` : p.design_change_id ? "Design change" : "Other"),
  }));
  return { open, payments };
}
