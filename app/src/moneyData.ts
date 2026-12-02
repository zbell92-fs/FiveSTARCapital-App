// Money: client milestones & payments for a project, and payouts (sub payments + commissions).
import { supabase } from "./supabase";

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
  id: string; kind: string; status: string; amount: number; trigger?: string; note?: string; createdAt: string; paidAt?: string;
  payee: string; payeeProfileId?: string; projectId?: string; project?: string; company?: string; pmId?: string; paidMethod?: string; checkNumber?: string;
}

export async function loadPayouts(): Promise<PayoutView[]> {
  const r = await supabase.from("payouts").select(`id, kind, status, amount, trigger, note, created_at, paid_at, paid_method, check_number,
      payee_profile_id, project_id, person:profiles!payouts_payee_profile_id_fkey(full_name), sub:subcontractors(company_name),
      project:projects(name, pm_id, client:clients(name), company:companies(slug))`)
    .order("created_at", { ascending: false }).limit(500);
  return (must(r) as Row[]).map((p) => ({
    id: p.id, kind: p.kind, status: p.status, amount: Number(p.amount), trigger: p.trigger ?? undefined, note: p.note ?? undefined,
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
  const { data } = await supabase.auth.getUser();
  must(await supabase.from("design_contracts").insert({ project_id: projectId, designer_id: designerId, price, created_by: data.user?.id }));
}
export async function recordDesignPayment(projectId: string, designId: string, stage: "deposit" | "concept" | "final" | "additional", amount: number, method: string) {
  must(await supabase.from("client_payments").insert({ project_id: projectId, design_contract_id: designId, design_stage: stage, amount, method }));
}
export async function plantingPlanDelivered(projectId: string, designerId: string) {
  must(await supabase.rpc("planting_plan_delivered", { p_project: projectId, p_designer: designerId }));
}
