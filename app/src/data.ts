// View models the screens use, loaded either from the live database or from sample data.
import { buildSubContracts, lineCost, linePrice, sum, totals, type CommissionTier, type PricedLine } from "@fsc/core";
import { effectiveUid, supabase } from "./supabase";
import { COMPANIES, PRICE_BOOK, PROJECTS, SUBS, type CompanySlug, type PriceBookItem } from "./sampleData";

export interface SubView {
  id: string;
  contractId?: string;
  name: string;
  signed: boolean;
  lines: PricedLine[]; // at cost (unitPrice 0)
  total: number;
  milestones: { name: string; amount: number }[];
  changeOrderCost: number;
  paid: number;
}

export type CoStatus = "draft" | "approved" | "sent" | "client_signed" | "void";

export interface ChangeOrderView {
  id: string;
  number: number;
  reviewed: boolean;
  title: string;
  price: number;
  cost: number;
  signed: boolean;
  status: CoStatus;
  internal: boolean;
  flagged: boolean;
  /** Each sub with work on this change order and whether they signed off on it (no sign-off = their payment is held). */
  subSignoffs: { subId: string; name: string; signed: boolean }[];
}

export const CO_STATUS_LABEL: Record<CoStatus, string> = {
  draft: "Draft", approved: "Approved", sent: "Sent to client", client_signed: "Client signed", void: "Void",
};

export interface SubOption { id: string; name: string; trades: string[] }

export interface ProjectView {
  id: string;
  company: CompanySlug;
  client: string;
  name: string;
  city: string;
  status: string;
  salesperson: string;
  pm: string;
  salespersonId?: string;
  pmId?: string;
  rawStatus: string;
  lines: PricedLine[];
  payments: number[];
  subs: SubView[];
  changeOrders: ChangeOrderView[];
  /** Scope of work: the sold install quote's lines, or the latest proposed quote while quoting. */
  scope?: ScopeView;
  design?: { status: string; designer?: string; conceptAt?: string; finalAt?: string };
  jobWalkAt?: string;
  completedAt?: string;
  onHold?: boolean;
  imported?: boolean;
}

export interface ScopeLine extends PricedLine { subId?: string; section?: string }
export interface ScopeView {
  quoteStatus: string; // draft | sent | client_signed | countersigned | ...
  sold: boolean;
  lines: ScopeLine[];
  changeOrders: { id: string; number: number; title: string; status: CoStatus; internal: boolean; lines: ScopeLine[] }[];
}

export interface Me {
  id: string;
  viewingAs?: boolean; // an admin is viewing the app as this person
  name: string;
  roles: string[];
  companies: CompanySlug[]; // companies this person works in
  coTiers?: CommissionTier[]; // personal change order commission tiers (e.g. Scott Armstrong)
}

const STATUS_LABEL: Record<string, string> = {
  quoting: "Quoting", sold: "Sold", job_walk: "Job walk", scheduled: "Scheduled", in_progress: "In progress",
  punch_list: "Punch list", complete: "Complete", warranty: "Warranty", cancelled: "Cancelled",
};

// ------------------------------------------------------------------ sample data

export function sampleProjects(): ProjectView[] {
  return PROJECTS.map((p) => {
    const drafts = buildSubContracts(p.lines, p.assignments, p.milestones);
    const signedCOs = p.changeOrders.filter((c) => c.signed);
    return {
      id: p.id, company: p.company, client: p.client, name: p.name, city: p.city, status: p.status,
      salesperson: p.salesperson, pm: p.pm, rawStatus: "in_progress", lines: p.lines,
      payments: p.milestones.filter((m) => m.paid).map((m) => m.amount),
      subs: drafts.map((d) => ({
        id: d.subcontractorId, name: SUBS[d.subcontractorId]?.name ?? d.subcontractorId,
        signed: SUBS[d.subcontractorId]?.signed ?? false, lines: d.lines, total: d.total,
        milestones: d.milestones.map((m) => ({ name: m.name, amount: m.amount })),
        changeOrderCost: d.subcontractorId === "dss" ? sum(signedCOs.map((c) => totals(c.lines).cost)) : 0,
        paid: 0,
      })),
      changeOrders: p.changeOrders.map((c, i) => ({ id: `${p.id}-co${i}`, number: i + 1, reviewed: true, title: c.title, price: totals(c.lines).price, cost: totals(c.lines).cost, signed: c.signed,
        status: (c.signed ? "client_signed" : "draft") as CoStatus, internal: false, flagged: false, subSignoffs: [] })),
      scope: {
        quoteStatus: "countersigned", sold: true,
        lines: p.lines.map((l) => ({ ...l, subId: p.assignments[l.id] })),
        changeOrders: p.changeOrders.map((c, i) => ({ id: `${p.id}-co${i}`, number: i + 1, title: c.title, internal: false,
          status: (c.signed ? "client_signed" : "sent") as CoStatus, lines: c.lines.map((l) => ({ ...l })) })),
      },
    };
  });
}

export const samplePriceBook = (): PriceBookItem[] => PRICE_BOOK;

// ------------------------------------------------------------------ live database

type Row = Record<string, any>;

const toLine = (l: Row): PricedLine => ({
  id: l.id, description: l.description, quantity: Number(l.quantity), unit: l.unit,
  unitCost: Number(l.unit_cost ?? 0), unitPrice: Number(l.unit_price ?? 0), trade: l.trade ?? undefined,
  isOption: l.is_option ?? false, optionSelected: l.option_selected ?? false,
});

export async function loadMe(): Promise<Me | null> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return null;
  const uid = await effectiveUid();
  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", uid).maybeSingle();
  const { data: rows } = await supabase.from("memberships").select("role, company:companies(slug)").eq("profile_id", uid);
  const list = (rows ?? []) as Row[];
  const companies = [...new Set(list.map((r) => r.company?.slug as CompanySlug).filter(Boolean))];
  const { data: settings } = await supabase.from("commission_settings").select("co_tiers").eq("profile_id", uid).maybeSingle();
  return {
    id: uid,
    viewingAs: uid !== auth.user.id,
    coTiers: (settings?.co_tiers as CommissionTier[] | undefined) ?? undefined,
    name: profile?.full_name ?? auth.user.email ?? "",
    roles: [...new Set(list.map((r) => r.role as string))],
    companies: companies.length ? companies : ["fivestar"],
  };
}

export async function loadProjects(): Promise<ProjectView[]> {
  const { data, error } = await supabase
    .from("projects")
    .select(`id, name, status, salesperson_id, pm_id, job_walk_at, completed_at, on_hold, imported,
      company:companies(slug),
      client:clients(name),
      property:properties(city),
      salesperson:profiles!projects_salesperson_id_fkey(full_name),
      pm:profiles!projects_pm_id_fkey(full_name),
      quotes(id, kind, status, created_at, quote_sections(id, name), quote_lines(*)),
      design_contracts(status, concept_meeting_at, final_at, designer:profiles!design_contracts_designer_id_fkey(full_name)),
      client_payments(amount),
      change_orders(id, title, number, type, status, owner_flagged, owner_reviewed_at, change_order_lines(id, description, quantity, unit, unit_cost, unit_price, subcontractor_id), change_order_sub_signoffs(subcontractor_id, status, signed_at, subcontractor:subcontractors(company_name))),
      sub_contracts(id, status, subcontractor:subcontractors(id, company_name),
        sub_contract_lines(id, description, quantity, unit, unit_cost),
        sub_milestones(name, amount))`)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);

  return (data ?? []).map((p: Row) => {
    const sold = (p.quotes ?? []).filter((q: Row) => q.kind === "install" && q.status === "countersigned");
    const lines: PricedLine[] = sold.flatMap((q: Row) => (q.quote_lines ?? []).map(toLine));
    const cos: Row[] = (p.change_orders ?? []).sort((a: Row, b: Row) => a.number - b.number);
    const coLines = (co: Row) => (co.change_order_lines ?? []).map((l: Row) => toLine(l));
    // Scope: the sold install quote; while quoting, the newest install quote that is not declined.
    const installs: Row[] = (p.quotes ?? []).filter((q: Row) => q.kind === "install")
      .sort((a: Row, b: Row) => String(b.created_at).localeCompare(String(a.created_at)));
    const scopeQuote = installs.find((q) => q.status === "countersigned") ?? installs.find((q) => q.status !== "declined");
    const scopeLine = (q: Row) => (l: Row): ScopeLine => ({ ...toLine(l), subId: l.subcontractor_id ?? undefined,
      section: (q.quote_sections ?? []).find((x: Row) => x.id === l.section_id)?.name });
    const dc = Array.isArray(p.design_contracts) ? p.design_contracts[0] : p.design_contracts;
    return {
      scope: scopeQuote ? {
        quoteStatus: scopeQuote.status, sold: scopeQuote.status === "countersigned",
        lines: (scopeQuote.quote_lines ?? []).sort((a: Row, b: Row) => (a.sort ?? 0) - (b.sort ?? 0)).map(scopeLine(scopeQuote)),
        changeOrders: cos.filter((co) => co.status !== "void").map((co) => ({
          id: co.id, number: co.number, title: co.title, status: co.status as CoStatus, internal: co.type === "internal",
          lines: (co.change_order_lines ?? []).map((l: Row): ScopeLine => ({ ...toLine(l), subId: l.subcontractor_id ?? undefined })),
        })),
      } : undefined,
      design: dc ? { status: dc.status, designer: dc.designer?.full_name, conceptAt: dc.concept_meeting_at ?? undefined, finalAt: dc.final_at ?? undefined } : undefined,
      jobWalkAt: p.job_walk_at ?? undefined,
      completedAt: p.completed_at ?? undefined,
      onHold: !!p.on_hold,
      imported: !!p.imported,
      id: p.id,
      company: (p.company?.slug ?? "fivestar") as CompanySlug,
      client: p.client?.name ?? "",
      name: p.name,
      city: p.property?.city ?? "",
      status: STATUS_LABEL[p.status] ?? p.status,
      salesperson: p.salesperson?.full_name ?? "Unassigned",
      pm: p.pm?.full_name ?? "Unassigned",
      salespersonId: p.salesperson_id ?? undefined,
      pmId: p.pm_id ?? undefined,
      rawStatus: p.status,
      lines,
      payments: (p.client_payments ?? []).map((x: Row) => Number(x.amount)),
      subs: (p.sub_contracts ?? []).map((sc: Row) => {
        const subId = sc.subcontractor?.id;
        const scLines: PricedLine[] = (sc.sub_contract_lines ?? []).map((l: Row) => toLine({ ...l, unit_price: 0 }));
        const coCost = sum(cos.filter((co) => co.status === "client_signed" || co.status === "approved")
          .flatMap((co) => (co.change_order_lines ?? []).filter((l: Row) => l.subcontractor_id === subId))
          .map((l: Row) => Math.round(Number(l.quantity) * Number(l.unit_cost))));
        return {
          id: subId, contractId: sc.id, name: sc.subcontractor?.company_name ?? "", signed: sc.status === "signed",
          lines: scLines, total: sum(scLines.map(lineCost)),
          milestones: (sc.sub_milestones ?? []).map((m: Row) => ({ name: m.name, amount: Number(m.amount) })),
          changeOrderCost: coCost, paid: 0,
        };
      }),
      changeOrders: cos.map((co) => ({
        id: co.id,
        number: co.number,
        reviewed: !!co.owner_reviewed_at,
        title: `CO ${co.number}: ${co.title}`,
        price: co.type === "internal" ? 0 : sum(coLines(co).map(linePrice)),
        cost: sum(coLines(co).map(lineCost)),
        signed: co.status === "client_signed",
        status: co.status as CoStatus,
        internal: co.type === "internal",
        flagged: !!co.owner_flagged,
        subSignoffs: (co.change_order_sub_signoffs ?? []).map((x: Row) => ({ subId: x.subcontractor_id, name: x.subcontractor?.company_name ?? "Sub", signed: x.status === "signed" })),
      })),
    };
  });
}

export async function loadPriceBook(): Promise<PriceBookItem[]> {
  const { data, error } = await supabase.from("price_book_items").select("id, name, unit, unit_cost, unit_price, trade, pass_through").eq("active", true).order("name");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: Row) => ({ id: r.id, name: r.name, unit: r.unit, unitCost: Number(r.unit_cost), unitPrice: Number(r.unit_price), trade: r.trade ?? "", passThrough: !!r.pass_through }));
}

export async function loadSubcontractors(): Promise<SubOption[]> {
  const { data, error } = await supabase.from("subcontractors").select("id, company_name, trades").eq("active", true).order("company_name");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: Row) => ({ id: r.id, name: r.company_name, trades: r.trades ?? [] }));
}

export interface NewChangeOrder {
  projectId: string;
  title: string;
  reason: string;
  paymentEffect?: string;
  scheduleEffect?: string;
  type: "client_billed" | "internal";
  origin: "client" | "sub" | "pm";
  approve: boolean;
  ownerFlagged: boolean;
  lines: { priceBookItemId?: string; description: string; quantity: number; unit: string; unitCost: number; unitPrice: number; subcontractorId?: string }[];
}

/** Saves a change order (and its lines) under the project. PMs approve their own change orders. */
export async function saveChangeOrder(co: NewChangeOrder): Promise<number> {
  const uid = await effectiveUid();
  const { data: last, error: e1 } = await supabase.from("change_orders").select("number")
    .eq("project_id", co.projectId).order("number", { ascending: false }).limit(1);
  if (e1) throw new Error(e1.message);
  const number = ((last?.[0]?.number as number | undefined) ?? 0) + 1;
  const now = new Date().toISOString();
  const { data: inserted, error: e2 } = await supabase.from("change_orders").insert({
    project_id: co.projectId, number, title: co.title.trim(), reason: co.reason.trim() || null,
    type: co.type, origin: co.origin, status: co.approve ? "approved" : "draft",
    sold_by: uid, approved_by: co.approve ? uid : null, approved_at: co.approve ? now : null,
    owner_flagged: co.ownerFlagged,
    payment_effect: co.paymentEffect?.trim() || null, schedule_effect: co.scheduleEffect?.trim() || null,
  }).select("id").single();
  if (e2) throw new Error(e2.message);
  const { error: e3 } = await supabase.from("change_order_lines").insert(co.lines.map((l) => ({
    change_order_id: inserted.id, price_book_item_id: l.priceBookItemId ?? null, description: l.description,
    quantity: l.quantity, unit: l.unit, unit_cost: l.unitCost, unit_price: co.type === "internal" ? 0 : l.unitPrice,
    subcontractor_id: l.subcontractorId ?? null,
  })));
  if (e3) {
    await supabase.from("change_orders").delete().eq("id", inserted.id); // don't leave an empty change order behind
    throw new Error(e3.message);
  }
  return number;
}

// ------------------------------------------------------------------ tasks & people

export interface TaskView {
  id: string;
  title: string;
  notes?: string;
  dueDate?: string; // YYYY-MM-DD
  status: "open" | "done";
  source: string;
  projectId?: string;
  assigneeId: string;
  assignee: string;
  createdBy?: string;
}

export interface Person { id: string; name: string }

export async function loadTasks(): Promise<TaskView[]> {
  const { data, error } = await supabase.from("tasks")
    .select("id, title, notes, due_date, status, source, project_id, assignee_id, created_by, assignee:profiles!tasks_assignee_id_fkey(full_name)")
    .order("status").order("due_date", { ascending: true, nullsFirst: false }).limit(300);
  if (error) throw new Error(error.message);
  return (data ?? []).map((t: Row) => ({
    id: t.id, title: t.title, notes: t.notes ?? undefined, dueDate: t.due_date ?? undefined, status: t.status,
    source: t.source, projectId: t.project_id ?? undefined, assigneeId: t.assignee_id, assignee: t.assignee?.full_name ?? "",
    createdBy: t.created_by ?? undefined,
  }));
}

export async function loadPeople(): Promise<Person[]> {
  const { data, error } = await supabase.from("profiles").select("id, full_name").eq("active", true).order("full_name");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: Row) => ({ id: r.id, name: r.full_name }));
}

export async function addTask(t: { title: string; assigneeId: string; dueDate?: string; projectId?: string; companyId?: string; source?: string }) {
  const uid = await effectiveUid();
  const { error } = await supabase.from("tasks").insert({
    title: t.title.trim(), assignee_id: t.assigneeId, created_by: uid,
    due_date: t.dueDate || null, project_id: t.projectId ?? null,
    ...(t.companyId ? { company_id: t.companyId } : {}), ...(t.source ? { source: t.source } : {}),
  });
  if (error) throw new Error(error.message);
}

export async function setTaskDone(id: string, done: boolean) {
  const { error } = await supabase.from("tasks").update({ status: done ? "done" : "open", done_at: done ? new Date().toISOString() : null }).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function markChangeOrderReviewed(id: string) {
  const { error } = await supabase.from("change_orders").update({ owner_reviewed_at: new Date().toISOString() }).eq("id", id);
  if (error) throw new Error(error.message);
}

// ------------------------------------------------------------------ clients & new projects

export interface ClientOption { id: string; name: string; email?: string; phone?: string; properties: { id: string; street: string; city?: string }[] }
export interface StaffOption { id: string; name: string; role: string }

export async function loadClients(): Promise<ClientOption[]> {
  const { data, error } = await supabase.from("clients").select("id, name, email, phone, properties(id, street, city)").order("name").limit(2000);
  if (error) throw new Error(error.message);
  return (data ?? []).map((c: Row) => ({ id: c.id, name: c.name, email: c.email ?? undefined, phone: c.phone ?? undefined,
    properties: (c.properties ?? []).map((p: Row) => ({ id: p.id, street: p.street, city: p.city ?? undefined })) }));
}

/** Salespeople and PMs who work for this company. */
export async function loadCompanyStaff(company: CompanySlug): Promise<StaffOption[]> {
  const { data, error } = await supabase.from("memberships")
    .select("role, profile:profiles(id, full_name, active), company:companies!inner(slug)")
    .eq("company.slug", company).in("role", ["salesperson", "pm", "designer"]);
  if (error) throw new Error(error.message);
  return (data ?? []).filter((r: Row) => r.profile?.active !== false)
    .map((r: Row) => ({ id: r.profile.id, name: r.profile.full_name, role: r.role }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export interface NewProject {
  company: CompanySlug;
  clientId?: string;
  newClient?: { name: string; email?: string; phone?: string };
  propertyId?: string;
  newProperty?: { street: string; city?: string; postalCode?: string };
  name: string;
  salespersonId?: string;
  pmId?: string;
}

export async function createProject(np: NewProject): Promise<string> {
  const { data: co, error: e0 } = await supabase.from("companies").select("id").eq("slug", np.company).single();
  if (e0) throw new Error(e0.message);
  let clientId = np.clientId;
  if (!clientId) {
    const { data, error } = await supabase.from("clients").insert({
      name: np.newClient!.name.trim(), email: np.newClient!.email?.trim() || null, phone: np.newClient!.phone?.trim() || null,
    }).select("id").single();
    if (error) throw new Error(error.message);
    clientId = data.id;
  }
  let propertyId = np.propertyId;
  if (!propertyId && np.newProperty?.street.trim()) {
    const { data, error } = await supabase.from("properties").insert({
      client_id: clientId, street: np.newProperty.street.trim(), city: np.newProperty.city?.trim() || null,
      postal_code: np.newProperty.postalCode?.trim() || null,
    }).select("id").single();
    if (error) throw new Error(error.message);
    propertyId = data.id;
  }
  const { data, error } = await supabase.from("projects").insert({
    company_id: co.id, client_id: clientId, property_id: propertyId ?? null, name: np.name.trim(),
    status: "quoting", salesperson_id: np.salespersonId ?? null, pm_id: np.pmId ?? null,
  }).select("id").single();
  if (error) throw new Error(error.message);
  return data.id;
}

// ------------------------------------------------------------------ quotes

export interface QLine {
  key: string; itemId?: string; description: string; quantity: number; unit: string; unitCost: number; unitPrice: number;
  trade?: string; isOption: boolean; optionSelected: boolean; subId?: string; milestoneKey?: string; passThrough?: boolean;
}
export interface QSection { key: string; name: string; lines: QLine[] }
export interface QMilestone { key: string; name: string; amount: number; isDeposit: boolean; description?: string }
export interface QuoteDraft {
  quoteId?: string; status: string; sections: QSection[]; exclusions: string[]; milestones: QMilestone[];
  checklist?: Record<string, boolean>; client65?: boolean; sentAt?: string;
  approxStart?: string; approxCompletion?: string; usesSubs?: boolean; incorporatedDocs?: string;
}

export async function loadQuote(projectId: string): Promise<QuoteDraft> {
  const { data: quotes, error } = await supabase.from("quotes")
    .select("id, status, created_at, sent_at, contract_checklist, client_is_65_plus, approx_start, approx_completion, uses_subcontractors, incorporated_docs, quote_sections(id, name, sort), quote_lines(*), quote_exclusions(text)")
    .eq("project_id", projectId).eq("kind", "install").neq("status", "superseded")
    .order("created_at", { ascending: false }).limit(1);
  if (error) throw new Error(error.message);
  const { data: ms, error: e2 } = await supabase.from("payment_milestones").select("id, name, amount, sort, is_deposit, description")
    .eq("project_id", projectId).order("sort");
  if (e2) throw new Error(e2.message);
  const milestones = (ms ?? []).map((m: Row) => ({ key: m.id, name: m.name, amount: Number(m.amount), isDeposit: m.is_deposit, description: m.description ?? undefined }));
  const q = quotes?.[0] as Row | undefined;
  if (!q) return { status: "new", sections: [], exclusions: [], milestones };
  const lines: Row[] = (q.quote_lines ?? []).sort((a: Row, b: Row) => a.sort - b.sort);
  const toQ = (l: Row): QLine => ({
    key: l.id, itemId: l.price_book_item_id ?? undefined, description: l.description, quantity: Number(l.quantity), unit: l.unit,
    unitCost: Number(l.unit_cost), unitPrice: Number(l.unit_price), trade: l.trade ?? undefined, isOption: l.is_option,
    optionSelected: l.option_selected, subId: l.subcontractor_id ?? undefined, milestoneKey: l.milestone_id ?? undefined, passThrough: !!l.pass_through,
  });
  const sections: QSection[] = (q.quote_sections ?? []).sort((a: Row, b: Row) => a.sort - b.sort)
    .map((sec: Row) => ({ key: sec.id, name: sec.name, lines: lines.filter((l) => l.section_id === sec.id).map(toQ) }));
  const loose = lines.filter((l) => !l.section_id);
  if (loose.length) sections.push({ key: "loose", name: "Other", lines: loose.map(toQ) });
  return { quoteId: q.id, status: q.status, sections, exclusions: (q.quote_exclusions ?? []).map((e: Row) => e.text), milestones,
    checklist: q.contract_checklist ?? {}, client65: !!q.client_is_65_plus, sentAt: q.sent_at ?? undefined,
    approxStart: q.approx_start ?? undefined, approxCompletion: q.approx_completion ?? undefined, usesSubs: q.uses_subcontractors !== false, incorporatedDocs: q.incorporated_docs ?? undefined };
}

/** Saves a draft quote (replaces its sections, lines, exclusions and the project's payment schedule). */
export async function saveQuote(projectId: string, d: QuoteDraft): Promise<string> {
  const must = (r: { error: any }) => { if (r.error) throw new Error(r.error.message); };
  let quoteId = d.quoteId;
  if (!quoteId) {
    const r = await supabase.from("quotes").insert({ project_id: projectId, kind: "install" }).select("id").single();
    must(r); quoteId = r.data!.id as string;
  }
  must(await supabase.from("quote_lines").delete().eq("quote_id", quoteId));
  must(await supabase.from("quote_sections").delete().eq("quote_id", quoteId));
  must(await supabase.from("quote_exclusions").delete().eq("quote_id", quoteId));
  must(await supabase.from("payment_milestones").delete().eq("project_id", projectId));

  const msIds = new Map<string, string>();
  if (d.milestones.length) {
    const r = await supabase.from("payment_milestones").insert(d.milestones.map((m, i) => ({
      project_id: projectId, name: m.name.trim() || `Payment ${i + 1}`, amount: m.amount, sort: i, is_deposit: m.isDeposit, description: m.description?.trim() || null,
    }))).select("id, sort");
    must(r); for (const row of r.data ?? []) msIds.set(d.milestones[row.sort as number]!.key, row.id as string);
  }
  for (const [i, sec] of d.sections.entries()) {
    const r = await supabase.from("quote_sections").insert({ quote_id: quoteId, name: sec.name.trim() || `Section ${i + 1}`, sort: i }).select("id").single();
    must(r);
    if (sec.lines.length) {
      must(await supabase.from("quote_lines").insert(sec.lines.map((l, j) => ({
        quote_id: quoteId, section_id: r.data!.id, price_book_item_id: l.itemId ?? null, description: l.description,
        quantity: l.quantity, unit: l.unit, unit_cost: l.unitCost, unit_price: l.unitPrice, trade: l.trade ?? null,
        is_option: l.isOption, option_selected: l.optionSelected, subcontractor_id: l.subId ?? null,
        milestone_id: l.milestoneKey ? msIds.get(l.milestoneKey) ?? null : null, sort: j, pass_through: !!l.passThrough,
      }))));
    }
  }
  if (d.exclusions.length) must(await supabase.from("quote_exclusions").insert(d.exclusions.map((text) => ({ quote_id: quoteId, text }))));
  must(await supabase.from("quotes").update({ contract_checklist: d.checklist ?? {}, client_is_65_plus: !!d.client65,
    approx_start: d.approxStart || null, approx_completion: d.approxCompletion || null, uses_subcontractors: d.usesSubs !== false,
    incorporated_docs: d.incorporatedDocs?.trim() || null }).eq("id", quoteId));
  return quoteId!;
}

export async function markQuoteSold(quoteId: string) {
  const { error } = await supabase.rpc("mark_quote_sold", { p_quote: quoteId });
  if (error) throw new Error(error.message);
}

// ------------------------------------------------------------------ signing links

export const signUrl = (token: string) => `https://fivestarcapital.vercel.app/sign/${token}`;

export async function createCoSignoffLink(coId: string, subId: string): Promise<string> {
  const { data, error } = await supabase.rpc("create_co_signoff_request", { p_co: coId, p_sub: subId });
  if (error) throw new Error(error.message);
  return signUrl(data as string);
}

export async function createSignLink(type: "sub_contract" | "change_order" | "completion" | "quote", id: string): Promise<string> {
  const { data, error } = await supabase.rpc("create_sign_request", { p_type: type, p_id: id });
  if (error) throw new Error(error.message);
  return signUrl(data as string);
}

export async function getSignRequest(token: string): Promise<Row> {
  const { data, error } = await supabase.rpc("get_sign_request", { p_token: token });
  if (error) throw new Error(error.message);
  return data as Row;
}

export async function signDocument(token: string, name: string, agree: boolean, userAgent?: string) {
  const { error } = await supabase.rpc("sign_document", { p_token: token, p_name: name, p_agree: agree, p_user_agent: userAgent ?? null });
  if (error) throw new Error(error.message);
}

export async function startViewAs(profileId: string) {
  const { error } = await supabase.rpc("start_view_as", { p_target: profileId });
  if (error) throw new Error(error.message);
}
export async function stopViewAs() {
  const { error } = await supabase.rpc("stop_view_as");
  if (error) throw new Error(error.message);
}

export { COMPANIES };

// ------------------------------------------------------------------ California contract
export type ReadinessItem = { key: string; label: string; ok: boolean; blocking: boolean };
export async function loadReadiness(quoteId: string): Promise<ReadinessItem[]> {
  const { data, error } = await supabase.rpc("contract_readiness", { p_quote: quoteId });
  if (error) throw new Error(error.message);
  return (data ?? []) as ReadinessItem[];
}
export async function loadContract(quoteId: string): Promise<any> {
  const { data, error } = await supabase.rpc("quote_contract", { p_quote: quoteId });
  if (error) throw new Error(error.message);
  return data;
}
