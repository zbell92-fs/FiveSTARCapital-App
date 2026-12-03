// Money: client milestones & payments for a project, and payouts (sub payments + commissions).
import { effectiveUid, supabase } from "./supabase";

type Row = Record<string, any>;
const must = <T,>(r: { data: T; error: any }): T => { if (r.error) throw new Error(r.error.message); return r.data; };

export interface MilestoneMoney { id: string; name: string; amount: number; isDeposit: boolean; status: string; paid: number }
export interface CoMoney { id: string; number: number; title: string; price: number; paid: number }
export interface ProjectMoney { milestones: MilestoneMoney[]; changeOrders: CoMoney[]; payments: { id: string; amount: number; method: string; receivedAt: string; what: string }[] }

export async function loadProjectMoney(projectId: string): Promise<ProjectMoney> {
  const [ms, pays, cos] = await Promise.all([
    supabase.from("payment_milestones").select("id, name, amount, is_deposit, status, sort").eq("project_id", projectId).order("sort"),
    supabase.from("client_payments").select("id, amount, method, received_at, milestone_id, change_order_id").eq("project_id", projectId).order("received_at", { ascending: false }),
    supabase.from("change_orders").select("id, number, title, type, status, change_order_lines(quantity, unit_price)").eq("project_id", projectId).eq("type", "client_billed").eq("status", "client_signed"),
  ]);
  const payments = must(pays) as Row[];
  const milestones = (must(ms) as Row[]).map((m) => ({ id: m.id, name: m.name, amount: Number(m.amount), isDeposit: m.is_deposit, status: m.status,
    paid: payments.filter((p) => p.milestone_id === m.id).reduce((a, p) => a + Number(p.amount), 0) }));
  const changeOrders = (must(cos) as Row[]).map((c) => ({ id: c.id, number: c.number, title: c.title,
    price: (c.change_order_lines ?? []).reduce((a: number, l: Row) => a + Math.round(Number(l.quantity) * Number(l.unit_price)), 0),
    paid: payments.filter((p) => p.change_order_id === c.id).reduce((a, p) => a + Number(p.amount), 0) }));
  const name = (p: Row) => milestones.find((m) => m.id === p.milestone_id)?.name ?? (changeOrders.find((c) => c.id === p.change_order_id) ? `CO ${changeOrders.find((c) => c.id === p.change_order_id)!.number}` : "Other");
  return { milestones, changeOrders, payments: payments.map((p) => ({ id: p.id, amount: Number(p.amount), method: p.method, receivedAt: p.received_at, what: name(p) })) };
}

export async function setMilestoneStatus(id: string, status: "ready" | "invoiced") {
  must(await supabase.rpc("set_milestone_status", { p_id: id, p_status: status }));
}

export async function recordPayment(projectId: string, p: { milestoneId?: string; changeOrderId?: string; amount: number; method: string }) {
  must(await supabase.from("client_payments").insert({ project_id: projectId, milestone_id: p.milestoneId ?? null,
    change_order_id: p.changeOrderId ?? null, amount: p.amount, method: p.method }));
}

export interface PayoutView {
  id: string; kind: string; status: string; amount: number; dueBy?: string; trigger?: string; note?: string; createdAt: string; paidAt?: string;
  payee: string; payeeProfileId?: string; projectId?: string; project?: string; company?: string; pmId?: string; paidMethod?: string; checkNumber?: string;
}

export async function loadPayouts(): Promise<PayoutView[]> {
  const r = await supabase.from("payouts").select(`id, kind, status, amount, due_by, trigger, note, created_at, paid_at, paid_method, check_number,
      payee_profile_id, project_id, person:profiles!payouts_payee_profile_id_fkey(full_name), sub:subcontractors(company_name),
      project:projects(name, pm_id, client:clients(name), company:companies(slug))`)
    .order("created_at", { ascending: false }).limit(500);
  return (must(r) as Row[]).map((p) => ({
    id: p.id, kind: p.kind, status: p.status, amount: Number(p.amount), dueBy: p.due_by ?? undefined, trigger: p.trigger ?? undefined, note: p.note ?? undefined,
    createdAt: p.created_at, paidAt: p.paid_at ?? undefined, payee: p.person?.full_name ?? p.sub?.company_name ?? "",
    payeeProfileId: p.payee_profile_id ?? undefined, projectId: p.project_id ?? undefined,
    project: p.project ? `${p.project.client?.name ?? ""} · ${p.project.name}` : undefined, company: p.project?.company?.slug,
    pmId: p.project?.pm_id ?? undefined, paidMethod: p.paid_method ?? undefined, checkNumber: p.check_number ?? undefined,
  }));
}

export const okayPayout = async (id: string) => { must(await supabase.rpc("okay_payout", { p_id: id })); };
export const approvePayout = async (id: string) => { must(await supabase.rpc("approve_payout", { p_id: id })); };
export const markPayoutPaid = async (id: string, method: "check" | "ach", check?: string) => { must(await supabase.rpc("mark_payout_paid", { p_id: id, p_method: method, p_check: check ?? null })); };
export const releaseBonuses = async (): Promise<number> => must(await supabase.rpc("release_month_end_bonuses")) as number;
export const createAdvance = async (projectId: string, who: { profileId?: string; subId?: string }, amount: number, note: string) => {
  must(await supabase.rpc("create_advance", { p_project: projectId, p_profile: who.profileId ?? null, p_sub: who.subId ?? null, p_amount: amount, p_note: note }));
};
export const createBackcharge = async (projectId: string, subId: string, amount: number, note: string) => {
  must(await supabase.rpc("create_backcharge", { p_project: projectId, p_sub: subId, p_amount: amount, p_note: note }));
};
export async function loadSubNames(): Promise<{ id: string; name: string }[]> {
  return (must(await supabase.from("subcontractors").select("id, company_name").eq("active", true).order("company_name")) as Row[])
    .map((r) => ({ id: r.id, name: r.company_name }));
}
export const createClawback = async (profileId: string, projectId: string, amount: number, note: string) => {
  must(await supabase.rpc("create_clawback", { p_profile: profileId, p_project: projectId, p_amount: amount, p_note: note }));
};

// ------------------------------------------------------------------ design contracts

export interface DesignContract { id: string; designerId?: string; price: number; status: string; paid: Record<string, number> }

export async function loadDesign(projectId: string): Promise<DesignContract | null> {
  const r = must(await supabase.from("design_contracts").select("id, designer_id, price, status").eq("project_id", projectId).maybeSingle()) as Row | null;
  if (!r) return null;
  const pays = must(await supabase.from("client_payments").select("design_stage, amount").eq("design_contract_id", r.id)) as Row[];
  const paid: Record<string, number> = {};
  for (const p of pays) paid[p.design_stage] = (paid[p.design_stage] ?? 0) + Number(p.amount);
  return { id: r.id, designerId: r.designer_id ?? undefined, price: Number(r.price), status: r.status, paid };
}
export async function createDesign(projectId: string, designerId: string, price: number) {
  must(await supabase.from("design_contracts").insert({ project_id: projectId, designer_id: designerId, price, created_by: await effectiveUid() }));
}
export async function recordDesignPayment(projectId: string, designId: string, stage: "deposit" | "concept" | "final" | "additional", amount: number, method: string) {
  // Server function: the designer (who collects the design money) or anyone who can edit the project may record it.
  void projectId;
  must(await supabase.rpc("record_design_payment", { p_design: designId, p_stage: stage, p_amount: amount, p_method: method }));
}
export async function plantingPlanDelivered(projectId: string, designerId: string) {
  must(await supabase.rpc("planting_plan_delivered", { p_project: projectId, p_designer: designerId }));
}

// ------------------------------------------------------------------ job cost, WIP, payout checklist

export interface CostSummary {
  projectId: string; status: string; contract: number; budgetCost: number; coPrice: number; coCost: number; pendingCoCost: number;
  subContracts: number; receipts: number; subIncurred: number; subPaid: number; billedPaid: number; invoiced: number;
}
const toCost = (r: Row): CostSummary => ({
  projectId: r.project_id, status: r.status, contract: Number(r.contract), budgetCost: Number(r.budget_cost), coPrice: Number(r.co_price),
  coCost: Number(r.co_cost), pendingCoCost: Number(r.pending_co_cost), subContracts: Number(r.sub_contracts), receipts: Number(r.receipts),
  subIncurred: Number(r.sub_incurred), subPaid: Number(r.sub_paid), billedPaid: Number(r.billed_paid), invoiced: Number(r.invoiced),
});

export async function loadCostSummary(projectId: string): Promise<CostSummary | null> {
  const r = must(await supabase.from("project_cost_summary").select("*").eq("project_id", projectId).maybeSingle()) as Row | null;
  return r ? toCost(r) : null;
}

export async function loadWip(companyId: string): Promise<(CostSummary & { client: string; name: string })[]> {
  const rows = must(await supabase.from("project_cost_summary").select("*").eq("company_id", companyId)
    .in("status", ["sold", "job_walk", "scheduled", "in_progress", "punch_list"])) as Row[];
  const ids = rows.map((r) => r.project_id);
  const names = ids.length ? must(await supabase.from("projects").select("id, name, client:clients(name)").in("id", ids)) as Row[] : [];
  return rows.map((r) => ({ ...toCost(r), client: names.find((n) => n.id === r.project_id)?.client?.name ?? "", name: names.find((n) => n.id === r.project_id)?.name ?? "" }));
}

/** The job's money picture, derived from the cost summary. */
export function costPicture(c: CostSummary) {
  const revised = c.contract + c.coPrice;
  const estCost = c.budgetCost + c.coCost;
  const committed = c.subContracts + c.coCost + c.receipts;
  const forecastCost = Math.max(estCost, committed) + c.pendingCoCost;
  const incurred = c.subIncurred + c.receipts;
  const saleCostPct = c.contract ? c.budgetCost / c.contract : null;
  const forecastCostPct = revised ? forecastCost / revised : null;
  const pctComplete = forecastCost ? Math.min(1, incurred / forecastCost) : 0;
  const earned = Math.round(pctComplete * revised);
  const billed = Math.max(c.invoiced, c.billedPaid);
  return {
    revised, estCost, committed, forecastCost, incurred, paid: c.subPaid + c.receipts,
    saleCostPct, forecastCostPct, fadePoints: saleCostPct !== null && forecastCostPct !== null ? (forecastCostPct - saleCostPct) * 100 : 0,
    profit: revised - forecastCost, pctComplete, earned, billed, overUnder: billed - earned,
  };
}

export interface CheckItem { name: string; ok: boolean; blocking: boolean; detail: string }
export async function payoutChecklist(payoutId: string): Promise<CheckItem[]> {
  const rows = must(await supabase.rpc("payout_checklist", { p_payout: payoutId })) as Row[];
  return (rows ?? []).map((r) => ({ name: r.check_name, ok: r.ok, blocking: r.blocking, detail: r.detail }));
}

export async function companyIdFor(slug: string): Promise<string> {
  return (must(await supabase.from("companies").select("id").eq("slug", slug).single()) as Row).id as string;
}

export interface GoalRow { profileId: string; name: string; goal: number | null; sold: number }
/** Sales goal vs sold this month for each active salesperson of the company. Month = first day, "YYYY-MM-01". */
export async function loadSalesGoals(companyId: string, month: string): Promise<GoalRow[]> {
  const rows = must(await supabase.rpc("sales_month", { p_company: companyId, p_month: month })) as Row[];
  return (rows ?? []).map((r) => ({ profileId: r.profile_id, name: r.full_name, goal: r.goal === null ? null : Number(r.goal), sold: Number(r.sold) }))
    .sort((a, b) => b.sold - a.sold || a.name.localeCompare(b.name));
}

export async function setSalesGoal(companyId: string, profileId: string, month: string, amount: number | null) {
  if (amount === null) must(await supabase.from("sales_goals").delete().match({ company_id: companyId, profile_id: profileId, month }));
  else must(await supabase.from("sales_goals").upsert({ company_id: companyId, profile_id: profileId, month, amount }));
}

// ------------------------------------------------------------------ design changes (hourly, 2-hour minimum)
export interface DesignChange { id: string; description: string; hours: number; billedHours: number; rate: number; amount: number; paid: number; paidAt?: string; createdAt: string }
export async function loadDesignChanges(designId: string): Promise<DesignChange[]> {
  const rows = must(await supabase.from("design_changes").select("*").eq("design_contract_id", designId).order("created_at")) as Row[];
  const pays = rows.length ? must(await supabase.from("client_payments").select("design_change_id, amount").in("design_change_id", rows.map((r) => r.id))) as Row[] : [];
  return rows.map((r) => ({ id: r.id, description: r.description, hours: Number(r.hours), billedHours: Number(r.billed_hours), rate: Number(r.rate),
    amount: Number(r.amount), paid: pays.filter((p) => p.design_change_id === r.id).reduce((a, p) => a + Number(p.amount), 0),
    paidAt: r.paid_at ?? undefined, createdAt: r.created_at }));
}
export async function billDesignChange(designId: string, hours: number, description: string): Promise<number> {
  return Number(must(await supabase.rpc("bill_design_change", { p_design: designId, p_hours: hours, p_description: description })));
}
export async function payDesignChange(projectId: string, changeId: string, amount: number, method: string) {
  must(await supabase.from("client_payments").insert({ project_id: projectId, design_change_id: changeId, amount, method }));
}
export async function companyDesignRate(slug: string): Promise<{ rate: number; minHours: number }> {
  const r = must(await supabase.from("companies").select("design_hourly_rate, design_min_hours").eq("slug", slug).single()) as Row;
  return { rate: Number(r.design_hourly_rate), minHours: Number(r.design_min_hours) };
}
