// Projects hub data: estimates and designs boards (server functions apply the same visibility as RLS) and project notes.
import { supabase } from "./supabase";

type Row = Record<string, any>;
const must = <T,>(r: { data: T; error: any }): T => { if (r.error) throw new Error(r.error.message); return r.data; };
const num = (v: any) => (v === null || v === undefined ? 0 : Number(v));
const opt = <T,>(v: T | null | undefined): T | undefined => (v === null ? undefined : v);

export interface HubNote { kind: "note" | "meeting" | "lead"; body: string; at: string; author?: string }

export interface EstimateRow {
  quoteId: string; projectId: string; kind: "install" | "design"; status: string; version: number; amount: number;
  createdAt: string; sentAt?: string; clientSignedAt?: string; countersignedAt?: string; ageDays: number;
  client: string; phone?: string; projectName: string; projectStatus: string;
  salespersonId?: string; salesperson?: string; pm?: string; leadSource?: string;
  lastCalledAt?: string; openTasks: number; nextTaskDue?: string;
  portalOpenedAt?: string; signSentAt?: string; signExpiresAt?: string; signSignedAt?: string;
  notes: HubNote[];
}

export interface DesignRow {
  designId: string; projectId: string; designerId?: string; designer?: string; price: number; status: string;
  conceptMeetingAt?: string; finalAt?: string; createdAt: string;
  paid: { deposit: number; concept: number; final: number; additional: number };
  due: { deposit: number; concept: number; final: number };
  client: string; phone?: string; projectName: string; projectStatus: string; salespersonId?: string; salesperson?: string; pm?: string;
  designQuoteId?: string; designQuoteStatus?: string; designQuoteAmount: number;
  installStatus?: string; installAmount?: number; notes: HubNote[];
}

const toNotes = (v: any): HubNote[] => (Array.isArray(v) ? v : []).map((n: Row) => ({ kind: n.kind, body: n.body, at: n.at, author: opt(n.author) }));

export async function loadEstimates(companyId: string): Promise<EstimateRow[]> {
  return (must(await supabase.rpc("estimates_board", { p_company: companyId })) as Row[]).map((r) => ({
    quoteId: r.quote_id, projectId: r.project_id, kind: r.kind, status: r.status, version: num(r.version), amount: num(r.amount),
    createdAt: r.created_at, sentAt: opt(r.sent_at), clientSignedAt: opt(r.client_signed_at), countersignedAt: opt(r.countersigned_at),
    ageDays: num(r.age_days), client: r.client ?? "", phone: opt(r.phone), projectName: r.project_name ?? "", projectStatus: r.project_status,
    salespersonId: opt(r.salesperson_id), salesperson: opt(r.salesperson), pm: opt(r.pm), leadSource: opt(r.lead_source),
    lastCalledAt: opt(r.last_called_at), openTasks: num(r.open_tasks), nextTaskDue: opt(r.next_task_due),
    portalOpenedAt: opt(r.portal_opened_at), signSentAt: opt(r.sign_sent_at), signExpiresAt: opt(r.sign_expires_at), signSignedAt: opt(r.sign_signed_at),
    notes: toNotes(r.notes),
  }));
}

export async function loadDesigns(companyId: string): Promise<DesignRow[]> {
  return (must(await supabase.rpc("designs_board", { p_company: companyId })) as Row[]).map((r) => ({
    designId: r.design_id, projectId: r.project_id, designerId: opt(r.designer_id), designer: opt(r.designer), price: num(r.price), status: r.status,
    conceptMeetingAt: opt(r.concept_meeting_at), finalAt: opt(r.final_at), createdAt: r.created_at,
    paid: { deposit: num(r.paid_deposit), concept: num(r.paid_concept), final: num(r.paid_final), additional: num(r.paid_additional) },
    due: { deposit: num(r.due_deposit), concept: num(r.due_concept), final: num(r.due_final) },
    client: r.client ?? "", phone: opt(r.phone), projectName: r.project_name ?? "", projectStatus: r.project_status,
    salespersonId: opt(r.salesperson_id), salesperson: opt(r.salesperson), pm: opt(r.pm),
    designQuoteId: opt(r.design_quote_id), designQuoteStatus: opt(r.design_quote_status), designQuoteAmount: num(r.design_quote_amount),
    installStatus: opt(r.install_status), installAmount: r.install_amount === null || r.install_amount === undefined ? undefined : Number(r.install_amount),
    notes: toNotes(r.notes),
  }));
}

/** Adds a quick note to a project (the author is the signed-in person, set by the database). */
export async function addProjectNote(projectId: string, body: string, quoteId?: string) {
  must(await supabase.from("project_notes").insert({ project_id: projectId, body: body.trim(), quote_id: quoteId ?? null }));
}

// ------------------------------------------------------------------ design job offers (Tim's steps 7-9)
// Sales offers the design to one or more designers; the first to accept gets it, the rest are withdrawn,
// and Tim and the salesperson are told automatically.

export interface DesignerLoad { designerId: string; name: string; activeDesigns: number; openOffers: number }
export interface DesignOffer {
  id: string; designerId: string; designer: string; offeredBy?: string; status: "offered" | "accepted" | "declined" | "withdrawn";
  note?: string; responseNote?: string; createdAt: string; respondedAt?: string;
}
export interface MyDesignOffer { id: string; projectId: string; companyId: string; client: string; project: string; city?: string; offeredBy?: string; note?: string; createdAt: string }

export async function designerWorkload(companyId: string): Promise<DesignerLoad[]> {
  const rows = must(await supabase.rpc("designer_workload", { p_company: companyId })) as Row[];
  return (rows ?? []).map((r) => ({ designerId: r.designer_id, name: r.name, activeDesigns: num(r.active_designs), openOffers: num(r.open_offers) }));
}
export async function designOffersFor(projectId: string): Promise<DesignOffer[]> {
  const rows = must(await supabase.rpc("design_offers_for", { p_project: projectId })) as Row[];
  return (rows ?? []).map((r) => ({
    id: r.id, designerId: r.designer_id, designer: r.designer, offeredBy: opt(r.offered_by), status: r.status,
    note: opt(r.note), responseNote: opt(r.response_note), createdAt: r.created_at, respondedAt: opt(r.responded_at),
  }));
}
export async function myDesignOffers(): Promise<MyDesignOffer[]> {
  const rows = must(await supabase.rpc("my_design_offers")) as Row[];
  return (rows ?? []).map((r) => ({
    id: r.id, projectId: r.project_id, companyId: r.company_id, client: r.client, project: r.project, city: opt(r.city),
    offeredBy: opt(r.offered_by), note: opt(r.note), createdAt: r.created_at,
  }));
}
export async function offerDesignJob(projectId: string, designerId: string, note?: string) {
  return must(await supabase.rpc("offer_design_job", { p_project: projectId, p_designer: designerId, p_note: note || null })) as string;
}
export async function respondDesignOffer(offerId: string, accept: boolean, note?: string) {
  must(await supabase.rpc("respond_design_offer", { p_offer: offerId, p_accept: accept, p_note: note || null }));
}
