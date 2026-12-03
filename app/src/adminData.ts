// Management data: price book, subcontractors, team (people, roles, commission settings).
import { supabase } from "./supabase";
import type { CompanySlug } from "./sampleData";

type Row = Record<string, any>;
const must = <T,>(r: { data: T; error: any }): T => { if (r.error) throw new Error(r.error.message); return r.data; };

export interface PriceItem { id?: string; name: string; description?: string; unit: string; unitCost: number; unitPrice: number; trade?: string; productionPerDay?: number; active: boolean; passThrough?: boolean }

export async function loadPriceItems(): Promise<PriceItem[]> {
  const rows = must(await supabase.from("price_book_items").select("*").order("name")) as Row[];
  return rows.map((r) => ({ id: r.id, name: r.name, description: r.description ?? undefined, unit: r.unit, unitCost: Number(r.unit_cost),
    unitPrice: Number(r.unit_price), trade: r.trade ?? undefined, productionPerDay: r.production_per_day ? Number(r.production_per_day) : undefined, active: r.active, passThrough: !!r.pass_through }));
}
export async function savePriceItem(i: PriceItem) {
  const row = { name: i.name.trim(), description: i.description?.trim() || null, unit: i.unit.trim(), unit_cost: i.unitCost, unit_price: i.unitPrice,
    trade: i.trade?.trim() || null, production_per_day: i.productionPerDay ?? null, active: i.active, pass_through: !!i.passThrough };
  must(i.id ? await supabase.from("price_book_items").update(row).eq("id", i.id) : await supabase.from("price_book_items").insert(row));
}

export interface SubFull { id?: string; companyName: string; contactName?: string; email?: string; phone?: string; cslbLicense?: string; trades: string[];
  licenseExpires?: string; glExpires?: string; wcExpires?: string; w9: boolean; additionalInsured: boolean; active: boolean;
  cityLicense: boolean; cityLicenseExpires?: string; score?: SubScore }
export interface SubScore { jobs: number; late: number; punch: number; callbacks: number; backcharges: number; backchargeTotal: number }

export async function loadSubsFull(): Promise<SubFull[]> {
  const [rows, scores] = await Promise.all([
    supabase.from("subcontractors").select("*").order("company_name").then((r) => must(r) as Row[]),
    supabase.from("sub_scorecard").select("*").then((r) => (r.error ? [] : r.data) as Row[]),
  ]);
  const sc = Object.fromEntries(scores.map((x) => [x.subcontractor_id, { jobs: Number(x.jobs), late: Number(x.late_items), punch: Number(x.punch_items),
    callbacks: Number(x.callbacks), backcharges: Number(x.backcharges), backchargeTotal: Number(x.backcharge_total) }]));
  return rows.map((r) => ({ cityLicense: !!r.city_license_on_file, cityLicenseExpires: r.city_license_expires ?? undefined, score: sc[r.id], id: r.id, companyName: r.company_name, contactName: r.contact_name ?? undefined, email: r.email ?? undefined, phone: r.phone ?? undefined,
    cslbLicense: r.cslb_license ?? undefined, trades: r.trades ?? [], licenseExpires: r.license_expires ?? undefined, glExpires: r.insurance_gl_expires ?? undefined,
    wcExpires: r.insurance_wc_expires ?? undefined, w9: r.w9_on_file, additionalInsured: r.additional_insured, active: r.active }));
}
export async function saveSub(x: SubFull) {
  const row = { company_name: x.companyName.trim(), contact_name: x.contactName?.trim() || null, email: x.email?.trim() || null, phone: x.phone?.trim() || null,
    cslb_license: x.cslbLicense?.trim() || null, trades: x.trades, license_expires: x.licenseExpires || null, insurance_gl_expires: x.glExpires || null,
    insurance_wc_expires: x.wcExpires || null, w9_on_file: x.w9, additional_insured: x.additionalInsured, active: x.active,
    city_license_on_file: x.cityLicense, city_license_expires: x.cityLicenseExpires || null };
  must(x.id ? await supabase.from("subcontractors").update(row).eq("id", x.id) : await supabase.from("subcontractors").insert(row));
}

export type Role = "admin" | "owner_overview" | "office_support" | "receptionist" | "salesperson" | "pm" | "designer";
export interface Tier { maxCostPct: number; inclusive: boolean; rate: number; bonusRate: number }
export interface TeamMember {
  id: string; name: string; email?: string; phone?: string; active: boolean; contractor: boolean; hasLogin?: boolean;
  roles: { company: CompanySlug; role: Role }[];
  companyEmails: Partial<Record<CompanySlug, string>>; // their email at each company (Reply-To on that company's emails)
  salesRate: number; dockPct: number; coTiers: Tier[];
}
export const DEFAULT_TIERS: Tier[] = [
  { maxCostPct: 0.52, inclusive: false, rate: 0.10, bonusRate: 0.05 }, { maxCostPct: 0.61, inclusive: true, rate: 0.10, bonusRate: 0 },
];

export async function loadTeam(): Promise<TeamMember[]> {
  const [people, roles, settings, emails] = await Promise.all([
    supabase.from("profiles").select("id, full_name, email, phone, active, is_contractor").order("full_name"),
    supabase.from("memberships").select("profile_id, role, company:companies(slug)"),
    supabase.from("commission_settings").select("*"),
    supabase.from("company_emails").select("profile_id, email, company:companies(slug)"),
  ]);
  const es = must(emails) as Row[];
  const rs = must(roles) as Row[];
  const cs = must(settings) as Row[];
  return (must(people) as Row[]).filter((p) => !(rs.some((r) => r.profile_id === p.id && r.role === "subcontractor"))).map((p) => {
    const c = cs.find((x) => x.profile_id === p.id);
    return { id: p.id, name: p.full_name, email: p.email ?? undefined, phone: p.phone ?? undefined, active: p.active, contractor: p.is_contractor,
      roles: rs.filter((r) => r.profile_id === p.id).map((r) => ({ company: r.company?.slug, role: r.role })),
      companyEmails: Object.fromEntries(es.filter((e) => e.profile_id === p.id).map((e) => [e.company?.slug, e.email])),
      salesRate: c ? Number(c.sales_rate) : 0.08, dockPct: c ? Number(c.sales_dock_pct) : 0, coTiers: (c?.co_tiers as Tier[]) ?? DEFAULT_TIERS };
  });
}

let companyIds: Record<string, string> | null = null;
async function companyId(slug: CompanySlug) {
  if (!companyIds) companyIds = Object.fromEntries((must(await supabase.from("companies").select("id, slug")) as Row[]).map((c) => [c.slug, c.id]));
  return companyIds![slug]!;
}

/** Saves a person. Your own roles are never changed from here (so you can't lock yourself out). */
export async function saveMember(m: TeamMember | (Omit<TeamMember, "id"> & { id?: string }), selfId?: string) {
  const row = { full_name: m.name.trim(), email: m.email?.trim().toLowerCase() || null, phone: m.phone?.trim() || null, active: m.active, is_contractor: m.contractor };
  let id = m.id;
  if (id) must(await supabase.from("profiles").update(row).eq("id", id));
  else id = (must(await supabase.from("profiles").insert(row).select("id").single()) as Row).id as string;
  if (id !== selfId) {
    must(await supabase.from("memberships").delete().eq("profile_id", id).neq("role", "subcontractor"));
  }
  if (id !== selfId && m.roles.length) {
    const rows = await Promise.all(m.roles.map(async (r) => ({ profile_id: id, company_id: await companyId(r.company), role: r.role })));
    must(await supabase.from("memberships").insert(rows));
  }
  for (const slug of ["fivestar", "capital"] as CompanySlug[]) {
    const email = m.companyEmails[slug]?.trim().toLowerCase();
    const cid = await companyId(slug);
    if (email) must(await supabase.from("company_emails").upsert({ profile_id: id, company_id: cid, email }));
    else must(await supabase.from("company_emails").delete().eq("profile_id", id).eq("company_id", cid));
  }
  must(await supabase.from("commission_settings").upsert({ profile_id: id, sales_rate: m.salesRate, sales_dock_pct: m.dockPct, co_tiers: m.coTiers, updated_at: new Date().toISOString() }));
}

/** Roles other than admin that may delete records (signed documents can never be deleted). */
export async function loadDeleteRoles(): Promise<Role[]> {
  const rows = must(await supabase.from("role_permissions").select("role, can_delete")) as Row[];
  return rows.filter((r) => r.can_delete).map((r) => r.role as Role);
}
export async function setDeleteRole(role: Role, on: boolean) {
  must(await supabase.from("role_permissions").upsert({ role, can_delete: on }));
}

export interface CompanyOptions { creditCosReduceCommission: boolean; designHourlyRate: number; designMinHours: number; contractTerms: string; designTerms: string; warrantyUrl: string }
export async function loadCompanyOptions(slug: CompanySlug): Promise<{ id: string } & CompanyOptions> {
  const r = must(await supabase.from("companies").select("id, credit_cos_reduce_commission, design_hourly_rate, design_min_hours, contract_terms, design_terms, warranty_url").eq("slug", slug).single()) as Row;
  return { id: r.id, creditCosReduceCommission: r.credit_cos_reduce_commission, designHourlyRate: Number(r.design_hourly_rate), designMinHours: Number(r.design_min_hours),
    contractTerms: r.contract_terms ?? "", designTerms: r.design_terms ?? "", warrantyUrl: r.warranty_url ?? "" };
}
export async function setCompanyOption(companyId: string, key: "credit_cos_reduce_commission" | "design_hourly_rate" | "design_min_hours", value: boolean | number) {
  must(await supabase.rpc("set_company_option", { p_company: companyId, p_key: key, p_value: value }));
}
export async function setNoCommission(projectId: string, on: boolean) {
  must(await supabase.from("projects").update({ no_commission: on }).eq("id", projectId));
}
export async function loadNoCommission(projectId: string): Promise<boolean> {
  return !!(must(await supabase.from("projects").select("no_commission").eq("id", projectId).single()) as Row).no_commission;
}
export async function setCompanyTerms(companyId: string, contract: string, design: string, warrantyUrl: string) {
  must(await supabase.rpc("set_company_terms", { p_company: companyId, p_contract: contract, p_design: design, p_warranty_url: warrantyUrl }));
}
