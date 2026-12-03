// HQ dashboard, Sales page, My commissions and the ops meeting (replaces the Jobber-fed HQ dashboard and trackers).
import { effectiveUid, supabase } from "./supabase";

type Row = Record<string, any>;
const must = <T,>(r: { data: T; error: any }): T => { if (r.error) throw new Error(r.error.message); return r.data; };
const num = (v: any) => (v === null || v === undefined ? 0 : Number(v));

export type HqSummary = Record<
  "open_jobs" | "on_hold" | "open_contract" | "pending_cos" | "designs" | "collected_7d" | "collected_month" | "owed_subs" | "owed_commissions"
  | "sub_payments_overdue" | "open_invoices" | "invoices_past_due" | "not_invoiced" | "receivable" | "new_jobs_7d" | "closed_7d" | "sold_month" | "new_leads_7d", number>;

export const loadHqSummary = async (companyId: string): Promise<HqSummary> => {
  const v = must(await supabase.rpc("hq_summary", { p_company: companyId })) as Row;
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, num(x)])) as HqSummary;
};

export type HqJob = {
  projectId: string; number: number; client: string; name: string; status: string; pm?: string; salesperson?: string; subs?: string;
  contract: number; cost: number; costPct: number | null; invoiced: number; paid: number; onHold: boolean; holdReason?: string;
  readyToClose: boolean; lastActivity?: string; flags: string[];
};
export const loadHqJobs = async (companyId: string): Promise<HqJob[]> =>
  (must(await supabase.rpc("hq_jobs", { p_company: companyId })) as Row[]).map((r) => ({
    projectId: r.project_id, number: r.number, client: r.client, name: r.name, status: r.status, pm: r.pm ?? undefined,
    salesperson: r.salesperson ?? undefined, subs: r.subs ?? undefined, contract: num(r.contract), cost: num(r.cost),
    costPct: r.cost_pct === null ? null : Number(r.cost_pct), invoiced: num(r.invoiced), paid: num(r.paid), onHold: r.on_hold,
    holdReason: r.hold_reason ?? undefined, readyToClose: r.ready_to_close, lastActivity: r.last_activity ?? undefined, flags: r.flags ?? [],
  }));

// Flag key -> label, and whether it's a problem (warn) or an FYI (notice).
export const FLAGS: Record<string, [string, "warn" | "notice" | "info"]> = {
  cost_over_60: ["Cost over 60%", "warn"],
  no_cost: ["No cost entered", "warn"],
  no_sub: ["No sub assigned", "warn"],
  sub_unsigned: ["Sub hasn't signed", "warn"],
  cost_differs: ["Sub contracts ≠ estimate", "notice"],
  no_job_walk: ["No job walk set", "notice"],
  no_pm: ["No PM", "warn"],
  co_unsigned: ["Change order unsigned", "notice"],
  credit_no_backcharge: ["Credit CO, no back-charge", "notice"],
  needs_update: ["No update in 14 days", "notice"],
  no_salesperson: ["No salesperson", "notice"],
  ready_to_close: ["Ready to close", "info"],
  on_hold: ["On hold", "info"],
};

export const setProjectFlags = async (projectId: string, f: { onHold?: boolean; reason?: string; ready?: boolean }) => {
  must(await supabase.rpc("set_project_flags", { p_project: projectId, p_on_hold: f.onHold ?? null, p_reason: f.reason ?? null, p_ready: f.ready ?? null }));
};

// ---------------------------------------------------------------- Sales
export type SalesRow = {
  profileId: string; name: string; leads: number; quoted: number; sold: number; soldEstimates: number; soldDesigns: number;
  closeRate: number | null; avgSale: number; avgDaysToClose: number | null; openQuotes: number; openValue: number; collected: number; goal: number | null;
};
export const loadSalesReport = async (companyId: string, from: string, to: string): Promise<SalesRow[]> =>
  (must(await supabase.rpc("sales_report", { p_company: companyId, p_from: from, p_to: to })) as Row[]).map((r) => ({
    profileId: r.profile_id, name: r.full_name, leads: r.leads, quoted: r.quoted, sold: r.sold, soldEstimates: num(r.sold_estimates),
    soldDesigns: num(r.sold_designs), closeRate: r.close_rate === null ? null : Number(r.close_rate), avgSale: num(r.avg_sale),
    avgDaysToClose: r.avg_days_to_close === null ? null : Number(r.avg_days_to_close), openQuotes: r.open_quotes, openValue: num(r.open_value),
    collected: num(r.collected), goal: r.goal === null ? null : Number(r.goal),
  }));

export type CallItem = {
  quoteId?: string; projectId: string; salesperson?: string; salespersonId?: string; client: string; phone?: string; title: string;
  kind: string; amount: number; sentAt?: string; ageDays: number; group: "recent" | "going_cold" | "design_no_build"; calledAt?: string;
};
export const loadCallList = async (companyId: string): Promise<CallItem[]> =>
  (must(await supabase.rpc("call_list", { p_company: companyId })) as Row[]).map((r) => ({
    quoteId: r.quote_id ?? undefined, projectId: r.project_id, salesperson: r.salesperson ?? undefined, salespersonId: r.salesperson_id ?? undefined,
    client: r.client, phone: r.phone ?? undefined, title: r.title, kind: r.kind, amount: num(r.amount), sentAt: r.sent_at ?? undefined,
    ageDays: r.age_days ?? 0, group: r.grp, calledAt: r.called_at ?? undefined,
  }));

export const markCalled = async (quoteId: string, called: boolean) => {
  if (called) must(await supabase.from("quote_calls").upsert({ quote_id: quoteId, called_at: new Date().toISOString(), called_by: await effectiveUid() }));
  else must(await supabase.from("quote_calls").delete().eq("quote_id", quoteId));
};

export type Draft = { projectId: string; salesperson?: string; client: string; title: string; amount: number; days: number };
export const loadStaleDrafts = async (companyId: string): Promise<Draft[]> =>
  (must(await supabase.rpc("stale_drafts", { p_company: companyId })) as Row[]).map((r) => ({
    projectId: r.project_id, salesperson: r.salesperson ?? undefined, client: r.client, title: r.title, amount: num(r.amount), days: r.days,
  }));

export type LogRow = { soldOn: string; person?: string; personId?: string; role: string; client: string; title: string; kind: string; amount: number };
export const loadSalesLog = async (companyId: string, from: string, to: string): Promise<LogRow[]> =>
  (must(await supabase.rpc("sales_log", { p_company: companyId, p_from: from, p_to: to })) as Row[]).map((r) => ({
    soldOn: r.sold_on, person: r.person ?? undefined, personId: r.person_id ?? undefined, role: r.role, client: r.client, title: r.title,
    kind: r.kind, amount: num(r.amount),
  }));

// ---------------------------------------------------------------- My commissions
export type MyPayout = {
  id: string; kind: string; status: string; amount: number; trigger?: string; note?: string; createdAt: string; paidAt?: string;
  receivedAt?: string; paidMethod?: string; checkNumber?: string; projectId?: string; project?: string; company?: string;
};
export async function loadMyPayouts(): Promise<MyPayout[]> {
  const uid = await effectiveUid();
  const r = await supabase.from("payouts").select(`id, kind, status, amount, trigger, note, created_at, paid_at, received_at, paid_method, check_number,
      project_id, project:projects(name, number, client:clients(name), company:companies(slug))`)
    .eq("payee_profile_id", uid).neq("status", "void").order("created_at", { ascending: false }).limit(1000);
  return (must(r) as Row[]).map((p) => ({
    id: p.id, kind: p.kind, status: p.status, amount: num(p.amount), trigger: p.trigger ?? undefined, note: p.note ?? undefined,
    createdAt: p.created_at, paidAt: p.paid_at ?? undefined, receivedAt: p.received_at ?? undefined, paidMethod: p.paid_method ?? undefined,
    checkNumber: p.check_number ?? undefined, projectId: p.project_id ?? undefined,
    project: p.project ? `#${p.project.number} ${p.project.client?.name ?? ""} · ${p.project.name}` : undefined, company: p.project?.company?.slug,
  }));
}
export const markReceived = async (id: string, received: boolean) => {
  must(await supabase.rpc("mark_payout_received", { p_payout: id, p_received: received }));
};

// ---------------------------------------------------------------- Ops meeting
export const addMeetingNote = async (projectId: string, body: string) => {
  must(await supabase.from("meeting_notes").insert({ project_id: projectId, body: body.trim() }));
};
export type MeetingNote = { id: string; projectId: string; body: string; meetingOn: string; author?: string };
export const loadMeetingNotes = async (projectIds: string[]): Promise<MeetingNote[]> => {
  if (!projectIds.length) return [];
  const r = await supabase.from("meeting_notes").select("id, project_id, body, meeting_on, author:profiles(full_name)")
    .in("project_id", projectIds).order("created_at", { ascending: false }).limit(500);
  return (must(r) as Row[]).map((n) => ({ id: n.id, projectId: n.project_id, body: n.body, meetingOn: n.meeting_on, author: n.author?.full_name ?? undefined }));
};

export type Recap = {
  notes: { job: string; note: string }[]; tasks: { title: string; who?: string; due?: string }[]; new_jobs: string[]; completed: string[];
  on_hold: string[]; ready_to_close: string[]; recipients: string[]; missing_email: string[];
};
export const loadRecap = async (companyId: string, since: string): Promise<Recap> =>
  must(await supabase.rpc("ops_recap", { p_company: companyId, p_since: since })) as Recap;

export function recapText(company: string, r: Recap, date: string): string {
  const sec = (title: string, items: string[]) => (items.length ? `\n${title}\n${items.map((x) => `  • ${x}`).join("\n")}\n` : "");
  return `${company} ops meeting · ${date}\n`
    + sec("Job notes", r.notes.map((n) => `${n.job}: ${n.note}`))
    + sec("Action items", r.tasks.map((t) => `${t.title}${t.who ? ` (${t.who}${t.due ? `, due ${t.due}` : ""})` : ""}`))
    + sec("New jobs sold", r.new_jobs)
    + sec("Completed", r.completed)
    + sec("On hold", r.on_hold)
    + sec("Ready to close (Shamarie to zero out)", r.ready_to_close);
}
