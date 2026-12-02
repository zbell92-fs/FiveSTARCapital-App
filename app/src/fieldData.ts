// Scheduling and field data for one project (loaded when its field tabs are opened).
import { supabase } from "./supabase";

type Row = Record<string, any>;
const must = <T,>(r: { data: T; error: any }): T => { if (r.error) throw new Error(r.error.message); return r.data; };

export interface ScheduleItem { id?: string; name: string; trade?: string; subId?: string; start: string; end: string; doneAt?: string; subConfirmedAt?: string }
export interface DailyLog { id: string; date: string; workDone: string; issues?: string; author?: string }
export interface Issue { id: string; description: string; status: string; createdAt: string }
export interface PunchItem { id: string; description: string; subId?: string; byClient: boolean; doneAt?: string }
export interface Inspection { id: string; name: string; scheduledFor?: string; result?: string }
export interface Permit { id: string; kind: string; handledBy: string; status: string; feeAmount?: number; feeBilled: boolean; inspections: Inspection[] }
export interface Warranty { id: string; description: string; category: string; status: string; subId?: string; createdAt: string }
export interface SoldWork { trade?: string; quantity: number; productionPerDay?: number; subId?: string }

export interface FieldData {
  jobWalkAt?: string; startDate?: string; completedAt?: string;
  schedule: ScheduleItem[]; logs: DailyLog[]; issues: Issue[]; punch: PunchItem[]; permits: Permit[]; warranty: Warranty[];
  soldWork: SoldWork[];
}

export async function loadField(projectId: string): Promise<FieldData> {
  const [proj, sched, logs, issues, punch, permits, warranty, sold] = await Promise.all([
    supabase.from("projects").select("job_walk_at, start_date, completed_at").eq("id", projectId).single(),
    supabase.from("schedule_items").select("*").eq("project_id", projectId).order("sort"),
    supabase.from("daily_logs").select("id, log_date, work_done, issues, author:profiles(full_name)").eq("project_id", projectId).order("log_date", { ascending: false }),
    supabase.from("issues").select("id, description, status, created_at").eq("project_id", projectId).order("created_at", { ascending: false }),
    supabase.from("punch_items").select("*").eq("project_id", projectId).order("id"),
    supabase.from("permits").select("*, inspections(*)").eq("project_id", projectId),
    supabase.from("warranty_tickets").select("*").eq("project_id", projectId).order("created_at", { ascending: false }),
    supabase.from("quotes").select("quote_lines(quantity, trade, subcontractor_id, is_option, option_selected, item:price_book_items(production_per_day))")
      .eq("project_id", projectId).eq("kind", "install").eq("status", "countersigned"),
  ]);
  const p = must(proj) as Row;
  return {
    jobWalkAt: p.job_walk_at ?? undefined, startDate: p.start_date ?? undefined, completedAt: p.completed_at ?? undefined,
    schedule: (must(sched) as Row[]).map((r) => ({ id: r.id, name: r.name, trade: r.trade ?? undefined, subId: r.subcontractor_id ?? undefined,
      start: r.start_date, end: r.end_date, doneAt: r.done_at ?? undefined, subConfirmedAt: r.sub_confirmed_at ?? undefined })),
    logs: (must(logs) as Row[]).map((r) => ({ id: r.id, date: r.log_date, workDone: r.work_done, issues: r.issues ?? undefined, author: r.author?.full_name })),
    issues: (must(issues) as Row[]).map((r) => ({ id: r.id, description: r.description, status: r.status, createdAt: r.created_at })),
    punch: (must(punch) as Row[]).map((r) => ({ id: r.id, description: r.description, subId: r.subcontractor_id ?? undefined, byClient: r.added_by_client, doneAt: r.done_at ?? undefined })),
    permits: (must(permits) as Row[]).map((r) => ({ id: r.id, kind: r.kind, handledBy: r.handled_by, status: r.status,
      feeAmount: r.fee_amount ?? undefined, feeBilled: r.fee_billed,
      inspections: (r.inspections ?? []).map((i: Row) => ({ id: i.id, name: i.name, scheduledFor: i.scheduled_for ?? undefined, result: i.result ?? undefined })) })),
    warranty: (must(warranty) as Row[]).map((r) => ({ id: r.id, description: r.description, category: r.category, status: r.status, subId: r.subcontractor_id ?? undefined, createdAt: r.created_at })),
    soldWork: (must(sold) as Row[]).flatMap((q) => (q.quote_lines ?? []).filter((l: Row) => !l.is_option || l.option_selected)
      .map((l: Row) => ({ trade: l.trade ?? undefined, quantity: Number(l.quantity), productionPerDay: l.item?.production_per_day ? Number(l.item.production_per_day) : undefined, subId: l.subcontractor_id ?? undefined }))),
  };
}

const me = async () => { const { data } = await supabase.auth.getUser(); if (!data.user) throw new Error("Not signed in"); return data.user.id; };

export async function setProjectDates(projectId: string, d: { jobWalkAt?: string | null; startDate?: string | null; completed?: boolean }) {
  const patch: Row = {};
  if (d.jobWalkAt !== undefined) patch.job_walk_at = d.jobWalkAt ? new Date(`${d.jobWalkAt}T09:00:00-08:00`).toISOString() : null;
  if (d.startDate !== undefined) patch.start_date = d.startDate;
  if (d.completed) { patch.completed_at = new Date().toISOString(); patch.status = "complete"; }
  must(await supabase.from("projects").update(patch).eq("id", projectId));
}

/** Replace the project's schedule with these phases (in order). */
export async function saveSchedule(projectId: string, items: ScheduleItem[]) {
  must(await supabase.from("schedule_items").delete().eq("project_id", projectId));
  if (items.length) must(await supabase.from("schedule_items").insert(items.map((it, i) => ({
    project_id: projectId, name: it.name, trade: it.trade ?? null, subcontractor_id: it.subId ?? null,
    start_date: it.start, end_date: it.end, sort: i, done_at: it.doneAt ?? null, sub_confirmed_at: it.subConfirmedAt ?? null,
  }))));
}

export async function addLog(projectId: string, workDone: string, issues: string) {
  must(await supabase.from("daily_logs").insert({ project_id: projectId, author_id: await me(), work_done: workDone.trim(), issues: issues.trim() || null }));
}
export async function addIssue(projectId: string, description: string) {
  must(await supabase.from("issues").insert({ project_id: projectId, raised_by: await me(), description: description.trim() }));
}
export async function setIssueStatus(id: string, status: "open" | "resolved") {
  must(await supabase.from("issues").update({ status }).eq("id", id));
}
export async function addPunch(projectId: string, description: string, subId?: string) {
  must(await supabase.from("punch_items").insert({ project_id: projectId, description: description.trim(), subcontractor_id: subId ?? null, added_by: await me() }));
}
export async function setPunchDone(id: string, done: boolean) {
  must(await supabase.from("punch_items").update({ done_at: done ? new Date().toISOString() : null }).eq("id", id));
}
export async function addPermit(projectId: string, kind: string, handledBy: string) {
  must(await supabase.from("permits").insert({ project_id: projectId, kind, handled_by: handledBy }));
}
export async function updatePermit(id: string, patch: { status?: string; fee_amount?: number | null; fee_billed?: boolean }) {
  const extra: Row = {};
  if (patch.status === "submitted") extra.submitted_at = new Date().toISOString().slice(0, 10);
  if (patch.status === "approved") extra.approved_at = new Date().toISOString().slice(0, 10);
  must(await supabase.from("permits").update({ ...patch, ...extra }).eq("id", id));
}
export async function addInspection(permitId: string, name: string, date?: string) {
  must(await supabase.from("inspections").insert({ permit_id: permitId, name: name.trim(), scheduled_for: date || null }));
}
export async function setInspectionResult(id: string, result: "passed" | "failed" | null) {
  must(await supabase.from("inspections").update({ result, updated_by: await me() }).eq("id", id));
}
export async function addWarranty(projectId: string, description: string, category: string, subId?: string) {
  must(await supabase.from("warranty_tickets").insert({ project_id: projectId, description: description.trim(), category, subcontractor_id: subId ?? null }));
}
export async function setWarrantyStatus(id: string, status: string) {
  must(await supabase.from("warranty_tickets").update({ status }).eq("id", id));
}
