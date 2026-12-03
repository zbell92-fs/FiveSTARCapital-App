// Leads: intake, round robin, conversion to projects, source stats.
import { supabase } from "./supabase";
import type { CompanySlug } from "./sampleData";
import { createProject } from "./data";

type Row = Record<string, any>;
const must = <T,>(r: { data: T; error: any }): T => { if (r.error) throw new Error(r.error.message); return r.data; };

export const LEAD_SOURCES = ["Google", "Facebook", "Yelp", "Magazine ad", "Marketing company", "Referral", "Past client", "Company website",
  "Home show", "Direct mail", "Drive-by / sign", "Other"];
export const LEAD_CHANNELS = ["Phone", "Website form", "Email", "Walk-in"];

export interface Lead {
  id: string; clientName: string; phone?: string; email?: string; address?: string; services?: string; budget?: number;
  source: string; channel?: string; status: string; salespersonId?: string; salesperson?: string; consultAt?: string;
  projectId?: string; lostReason?: string; createdAt: string;
}
export interface SourceStat { source: string; leads: number; quoted: number; won: number; wonValue: number }

const companyId = async (slug: CompanySlug) => (must(await supabase.from("companies").select("id").eq("slug", slug).single()) as Row).id as string;

export async function loadLeads(company: CompanySlug): Promise<Lead[]> {
  const rows = must(await supabase.from("leads").select("*, salesperson:profiles!leads_salesperson_id_fkey(full_name), company:companies!inner(slug)")
    .eq("company.slug", company).order("created_at", { ascending: false }).limit(500)) as Row[];
  return rows.map((r) => ({ id: r.id, clientName: r.client_name ?? "(no name)", phone: r.phone ?? undefined, email: r.email ?? undefined,
    address: r.address ?? undefined, services: r.services_wanted ?? undefined, budget: r.budget ? Number(r.budget) : undefined, source: r.source,
    channel: r.channel ?? undefined, status: r.status, salespersonId: r.salesperson_id ?? undefined, salesperson: r.salesperson?.full_name,
    consultAt: r.consult_at ?? undefined, projectId: r.project_id ?? undefined, lostReason: r.lost_reason ?? undefined, createdAt: r.created_at }));
}

export async function loadSourceStats(company: CompanySlug): Promise<SourceStat[]> {
  const id = await companyId(company);
  const rows = must(await supabase.from("lead_source_stats").select("*").eq("company_id", id)) as Row[];
  return rows.map((r) => ({ source: r.source, leads: Number(r.leads), quoted: Number(r.quoted), won: Number(r.won), wonValue: Number(r.won_value) }))
    .sort((a, b) => b.leads - a.leads);
}

export async function suggestSalesperson(company: CompanySlug): Promise<string | undefined> {
  const r = await supabase.rpc("suggest_salesperson", { p_company: await companyId(company) });
  return (must(r) as string | null) ?? undefined;
}

export interface NewLead { clientName: string; phone?: string; email?: string; address?: string; services?: string; budget?: number;
  source: string; channel?: string; salespersonId?: string; consultAt?: string }

export async function createLead(company: CompanySlug, l: NewLead) {
  must(await supabase.from("leads").insert({
    company_id: await companyId(company), client_name: l.clientName.trim(), phone: l.phone?.trim() || null, email: l.email?.trim() || null,
    address: l.address?.trim() || null, services_wanted: l.services?.trim() || null, budget: l.budget ?? null, source: l.source,
    channel: l.channel ?? null, salesperson_id: l.salespersonId ?? null, consult_at: l.consultAt ?? null,
    status: l.consultAt ? "consult_booked" : "new",
  }));
}

export async function markLeadLost(id: string, reason: string) {
  must(await supabase.from("leads").update({ status: "lost", lost_reason: reason.trim() || null }).eq("id", id));
}

/** Turn a lead into a client + project (quoting), linked back to the lead. */
export async function convertLead(company: CompanySlug, lead: Lead): Promise<string> {
  const [street, ...rest] = (lead.address ?? "").split(",");
  const projectId = await createProject({
    company, newClient: { name: lead.clientName, email: lead.email, phone: lead.phone },
    newProperty: { street: (street ?? "").trim() || "Address to confirm", city: rest.join(",").trim() || undefined },
    name: "Backyard", salespersonId: lead.salespersonId,
  });
  must(await supabase.from("projects").update({ lead_id: lead.id }).eq("id", projectId));
  must(await supabase.from("leads").update({ project_id: projectId }).eq("id", lead.id));
  return projectId;
}

export async function markQuoteSent(quoteId: string) {
  must(await supabase.rpc("mark_quote_sent", { p_quote: quoteId }));
}

/** Anything else this person has within 2 hours of that time, in either company (Mark sells for both). */
export async function scheduleConflicts(profileId: string, at: string, ignoreLead?: string): Promise<{ company: string; what: string; at: string }[]> {
  const rows = must(await supabase.rpc("schedule_conflicts", { p_profile: profileId, p_at: at, p_ignore_lead: ignoreLead ?? null })) as Row[];
  return (rows ?? []).map((r) => ({ company: r.company, what: r.what, at: r.at }));
}
