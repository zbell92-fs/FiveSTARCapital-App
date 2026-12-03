// SAMPLE data mirroring supabase/seed.sql, used until the app is connected to the live database.
import { dollars, type PricedLine } from "@fsc/core";

export type CompanySlug = "fivestar" | "capital";

export interface Company {
  slug: CompanySlug;
  name: string;
  license: string;
  phone: string;
  color: string;
  accent: string;
}

export const COMPANIES: Record<CompanySlug, Company> = {
  fivestar: { slug: "fivestar", name: "FiveSTAR Landscape", license: "952274", phone: "916-735-1100", color: "#225238", accent: "#7fb08f" },
  capital: { slug: "capital", name: "Capital Landscape", license: "910353", phone: "(916) 783-5080", color: "#346d21", accent: "#ba842c" },
};

export interface PriceBookItem {
  passThrough?: boolean;
  id: string;
  name: string;
  unit: string;
  unitCost: number;
  unitPrice: number;
  trade: string;
}

export const PRICE_BOOK: PriceBookItem[] = [
  { id: "pv", name: "Paver patio", unit: "sqft", unitCost: dollars(12), unitPrice: dollars(25), trade: "pavers" },
  { id: "cc", name: "Concrete flatwork", unit: "sqft", unitCost: dollars(10), unitPrice: dollars(20), trade: "concrete" },
  { id: "sd", name: "Sod install", unit: "sqft", unitCost: dollars(1.5), unitPrice: dollars(3.25), trade: "sod" },
  { id: "lt", name: "Low-voltage light fixture", unit: "unit", unitCost: dollars(180), unitPrice: dollars(400), trade: "lighting" },
  { id: "pl", name: "5-gallon plant", unit: "unit", unitCost: dollars(28), unitPrice: dollars(65), trade: "planting" },
  { id: "dm", name: "Demo and haul-off", unit: "sqft", unitCost: dollars(1), unitPrice: dollars(2.5), trade: "concrete" },
];

export interface Sub {
  id: string;
  name: string;
  signed: boolean;
}

export const SUBS: Record<string, Sub> = {
  wcp: { id: "wcp", name: "West Coast Pavingstone", signed: true },
  dss: { id: "dss", name: "DSS Landscape", signed: false },
};

export interface SampleProject {
  id: string;
  company: CompanySlug;
  client: string;
  name: string;
  city: string;
  status: string;
  salesperson: string;
  pm: string;
  lines: PricedLine[];
  assignments: Record<string, string>;
  milestones: { id: string; name: string; amount: number; lineIds: string[]; paid: boolean }[];
  changeOrders: { title: string; lines: PricedLine[]; signed: boolean }[];
}

const line = (id: string, item: string, qty: number, trade?: string): PricedLine => {
  const p = PRICE_BOOK.find((i) => i.id === item)!;
  return { id, description: p.name, quantity: qty, unit: p.unit, unitCost: p.unitCost, unitPrice: p.unitPrice, trade: trade ?? p.trade };
};

export const PROJECTS: SampleProject[] = [
  {
    id: "p1",
    company: "fivestar",
    client: "SAMPLE Jane Homeowner",
    name: "Backyard",
    city: "Folsom",
    status: "In progress",
    salesperson: "TJ Gagnier",
    pm: "Zachary Bell",
    lines: [line("a", "pv", 450), line("b", "cc", 300), line("c", "sd", 1200)],
    assignments: { a: "wcp", b: "wcp", c: "dss" },
    milestones: [
      { id: "m0", name: "Deposit", amount: dollars(1000), lineIds: [], paid: true },
      { id: "m1", name: "Concrete Pour", amount: dollars(14500), lineIds: ["a", "b"], paid: true },
      { id: "m2", name: "Completion", amount: dollars(5650), lineIds: ["c"], paid: false },
    ],
    changeOrders: [{ title: "CO 1: Add landscape lighting", lines: [line("co1", "lt", 4)], signed: true }],
  },
  {
    id: "p2",
    company: "capital",
    client: "SAMPLE Bob Client",
    name: "Front Yard",
    city: "Roseville",
    status: "Sold: job walk pending",
    salesperson: "Erik Peri",
    pm: "Unassigned",
    lines: [line("d", "dm", 600), line("e", "pl", 40), line("f", "sd", 800)],
    assignments: {},
    milestones: [
      { id: "m0", name: "Deposit", amount: dollars(1000), lineIds: [], paid: true },
      { id: "m1", name: "Completion", amount: dollars(5700), lineIds: ["d", "e", "f"], paid: false },
    ],
    changeOrders: [],
  },
];
