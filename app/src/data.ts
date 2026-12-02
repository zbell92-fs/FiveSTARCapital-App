// View models the screens use, loaded either from the live database or from sample data.
import { buildSubContracts, lineCost, linePrice, sum, totals, type PricedLine } from "@fsc/core";
import { supabase } from "./supabase";
import { COMPANIES, PRICE_BOOK, PROJECTS, SUBS, type CompanySlug, type PriceBookItem } from "./sampleData";

export interface SubView {
  id: string;
  name: string;
  signed: boolean;
  lines: PricedLine[]; // at cost (unitPrice 0)
  total: number;
  milestones: { name: string; amount: number }[];
  changeOrderCost: number;
  paid: number;
}

export interface ChangeOrderView {
  title: string;
  price: number;
  cost: number;
  signed: boolean;
}

export interface ProjectView {
  id: string;
  company: CompanySlug;
  client: string;
  name: string;
  city: string;
  status: string;
  salesperson: string;
  pm: string;
  lines: PricedLine[];
  payments: number[];
  subs: SubView[];
  changeOrders: ChangeOrderView[];
}

export interface Me {
  name: string;
  roles: string[];
  companies: CompanySlug[]; // companies this person works in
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
      salesperson: p.salesperson, pm: p.pm, lines: p.lines,
      payments: p.milestones.filter((m) => m.paid).map((m) => m.amount),
      subs: drafts.map((d) => ({
        id: d.subcontractorId, name: SUBS[d.subcontractorId]?.name ?? d.subcontractorId,
        signed: SUBS[d.subcontractorId]?.signed ?? false, lines: d.lines, total: d.total,
        milestones: d.milestones.map((m) => ({ name: m.name, amount: m.amount })),
        changeOrderCost: d.subcontractorId === "dss" ? sum(signedCOs.map((c) => totals(c.lines).cost)) : 0,
        paid: 0,
      })),
      changeOrders: p.changeOrders.map((c) => ({ title: c.title, price: totals(c.lines).price, cost: totals(c.lines).cost, signed: c.signed })),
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
  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", auth.user.id).maybeSingle();
  const { data: rows } = await supabase.from("memberships").select("role, company:companies(slug)").eq("profile_id", auth.user.id);
  const list = (rows ?? []) as Row[];
  const companies = [...new Set(list.map((r) => r.company?.slug as CompanySlug).filter(Boolean))];
  return {
    name: profile?.full_name ?? auth.user.email ?? "",
    roles: [...new Set(list.map((r) => r.role as string))],
    companies: companies.length ? companies : ["fivestar"],
  };
}

export async function loadProjects(): Promise<ProjectView[]> {
  const { data, error } = await supabase
    .from("projects")
    .select(`id, name, status,
      company:companies(slug),
      client:clients(name),
      property:properties(city),
      salesperson:profiles!projects_salesperson_id_fkey(full_name),
      pm:profiles!projects_pm_id_fkey(full_name),
      quotes(kind, status, quote_lines(*)),
      client_payments(amount),
      change_orders(title, number, type, status, change_order_lines(quantity, unit_cost, unit_price, subcontractor_id)),
      sub_contracts(status, subcontractor:subcontractors(id, company_name),
        sub_contract_lines(id, description, quantity, unit, unit_cost),
        sub_milestones(name, amount))`)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);

  return (data ?? []).map((p: Row) => {
    const sold = (p.quotes ?? []).filter((q: Row) => q.kind === "install" && q.status === "countersigned");
    const lines: PricedLine[] = sold.flatMap((q: Row) => (q.quote_lines ?? []).map(toLine));
    const cos: Row[] = (p.change_orders ?? []).sort((a: Row, b: Row) => a.number - b.number);
    const coLines = (co: Row) => (co.change_order_lines ?? []).map((l: Row) => toLine({ ...l, id: "", description: "", unit: "" }));
    return {
      id: p.id,
      company: (p.company?.slug ?? "fivestar") as CompanySlug,
      client: p.client?.name ?? "",
      name: p.name,
      city: p.property?.city ?? "",
      status: STATUS_LABEL[p.status] ?? p.status,
      salesperson: p.salesperson?.full_name ?? "Unassigned",
      pm: p.pm?.full_name ?? "Unassigned",
      lines,
      payments: (p.client_payments ?? []).map((x: Row) => Number(x.amount)),
      subs: (p.sub_contracts ?? []).map((sc: Row) => {
        const subId = sc.subcontractor?.id;
        const scLines: PricedLine[] = (sc.sub_contract_lines ?? []).map((l: Row) => toLine({ ...l, unit_price: 0 }));
        const coCost = sum(cos.filter((co) => co.status === "client_signed" || co.status === "approved")
          .flatMap((co) => (co.change_order_lines ?? []).filter((l: Row) => l.subcontractor_id === subId))
          .map((l: Row) => Math.round(Number(l.quantity) * Number(l.unit_cost))));
        return {
          id: subId, name: sc.subcontractor?.company_name ?? "", signed: sc.status === "signed",
          lines: scLines, total: sum(scLines.map(lineCost)),
          milestones: (sc.sub_milestones ?? []).map((m: Row) => ({ name: m.name, amount: Number(m.amount) })),
          changeOrderCost: coCost, paid: 0,
        };
      }),
      changeOrders: cos.map((co) => ({
        title: `CO ${co.number}: ${co.title}`,
        price: co.type === "internal" ? 0 : sum(coLines(co).map(linePrice)),
        cost: sum(coLines(co).map(lineCost)),
        signed: co.status === "client_signed",
      })),
    };
  });
}

export async function loadPriceBook(): Promise<PriceBookItem[]> {
  const { data, error } = await supabase.from("price_book_items").select("id, name, unit, unit_cost, unit_price, trade").eq("active", true).order("name");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r: Row) => ({ id: r.id, name: r.name, unit: r.unit, unitCost: Number(r.unit_cost), unitPrice: Number(r.unit_price), trade: r.trade ?? "" }));
}

export { COMPANIES };
