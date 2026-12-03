// Import from Jobber: upload Jobber's CSV exports one at a time; rows go to import_rows and import_jobber() turns them
// into clients, subs, leads, projects, quotes, change orders, milestones and payments for the company being viewed.
import { useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import type { S } from "./styles";
import { useTheme } from "./theme";
import { COMPANIES, type CompanySlug } from "./sampleData";
import { supabase } from "./supabase";
import { companyIdFor } from "./moneyData";

type Kind = "clients" | "requests" | "quotes" | "jobs" | "invoices" | "payments";
const KINDS: { kind: Kind; label: string; where: string; fields: [string, string[]][] }[] = [
  { kind: "clients", label: "1. Clients", where: "Clients → ⋯ More actions → Export clients",
    fields: [["Name", ["displayname", "clientname", "name", "companyname", "firstname"]], ["Email", ["emails", "email", "emailaddress"]],
      ["Phone", ["mainphones", "mainphone", "phone", "mobilephones", "phonenumber"]], ["Address", ["billingstreet1", "billingstreet", "billingaddress", "street1", "street", "address"]]] },
  { kind: "requests", label: "2. Requests", where: "Requests → filter All → Export",
    fields: [["Client", ["clientname", "client", "name", "contactname"]], ["Title", ["title", "servicedetails", "details"]], ["Status", ["status"]], ["Created", ["createddate", "created", "requestdate", "date"]]] },
  { kind: "quotes", label: "3. Quotes", where: "Quotes → filter All → Export (or Reports → Quotes)",
    fields: [["Quote #", ["quote", "quotenumber", "quoteno", "number"]], ["Client", ["clientname", "client", "name"]], ["Title", ["title", "quotetitle", "jobtitle"]],
      ["Status", ["status", "quotestatus"]], ["Salesperson", ["salesperson", "salespersonname"]], ["Total", ["total", "totalprice", "quotetotal", "total$", "amount", "subtotal"]]] },
  { kind: "jobs", label: "4. Jobs", where: "Jobs → filter All → Export",
    fields: [["Client", ["clientname", "client", "name"]], ["Title", ["title", "jobtitle"]], ["Start", ["startdate", "start", "scheduledstart"]], ["Completed", ["completeddate", "completed", "closeddate", "closed"]]] },
  { kind: "invoices", label: "5. Invoices", where: "Invoices → filter All → Export",
    fields: [["Invoice #", ["invoice", "invoicenumber", "invoiceno", "number"]], ["Client", ["clientname", "client", "name"]], ["Subject", ["subject", "title"]],
      ["Status", ["status"]], ["Total", ["total", "invoicetotal", "total$", "amount"]]] },
  { kind: "payments", label: "6. Payments", where: "Reports → Transactions / Payments → Export",
    fields: [["Date", ["date", "paymentdate", "entrydate", "paiddate"]], ["Client", ["clientname", "client", "name"]], ["Invoice #", ["invoice", "invoicenumber", "invoiceno", "invoices"]],
      ["Amount", ["amount", "total", "paymentamount", "amount$"]], ["Method", ["method", "paymentmethod", "type", "paymenttype"]]] },
];

const norm = (h: string) => h.toLowerCase().replace(/[^a-z0-9$]/g, "");
/** RFC 4180 CSV: quoted fields, doubled quotes, commas and newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let f = ""; let q = false;
  const t = text.replace(/^﻿/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
    if (c === '"') q = true;
    else if (c === ",") { row.push(f); f = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(f); f = ""; if (row.some((x) => x.trim())) rows.push(row); row = []; }
    else f += c;
  }
  row.push(f); if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}
const pickFile = (): Promise<{ name: string; text: string } | null> => new Promise((resolve) => {
  if (Platform.OS !== "web") return resolve(null);
  const input = document.createElement("input"); input.type = "file"; input.accept = ".csv,text/csv";
  input.onchange = async () => { const file = input.files?.[0]; resolve(file ? { name: file.name, text: await file.text() } : null); };
  input.click();
});
const uuid = () => (globalThis.crypto as any).randomUUID() as string;

export function JobberImport({ s, company }: { s: S; company: CompanySlug }) {
  const theme = useTheme();
  const [kind, setKind] = useState<Kind>("clients");
  const [file, setFile] = useState<{ name: string; rows: Record<string, string>[]; headers: string[] } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<{ done: number; skipped: number; errors: number; notes: string[] } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const spec = KINDS.find((k) => k.kind === kind)!;

  const choose = async () => {
    setProblem(null); setResult(null);
    const f = await pickFile(); if (!f) return;
    const table = parseCsv(f.text);
    if (table.length < 2) return setProblem("That file has no rows.");
    const headers = table[0].map(norm);
    const rows = table.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? "").trim()])));
    setFile({ name: f.name, rows, headers: table[0] });
  };
  const run = async () => {
    if (!file) return;
    setProblem(null); setResult(null);
    try {
      const companyId = await companyIdFor(company);
      const total = { done: 0, skipped: 0, errors: 0, notes: [] as string[] };
      for (let i = 0; i < file.rows.length; i += 150) {
        setBusy(`Importing ${Math.min(i + 150, file.rows.length)} of ${file.rows.length}…`);
        const batch = uuid();
        const chunk = file.rows.slice(i, i + 150).map((row) => ({ batch, company_id: companyId, kind, file_name: file.name, row }));
        const up = await supabase.from("import_rows").insert(chunk); if (up.error) throw new Error(up.error.message);
        const r = await supabase.rpc("import_jobber", { p_batch: batch }); if (r.error) throw new Error(r.error.message);
        total.done += r.data.done; total.skipped += r.data.skipped; total.errors += r.data.errors;
        const bad = await supabase.from("import_rows").select("status, message, row").eq("batch", batch).in("status", ["error", "skipped"]).limit(200);
        for (const b of bad.data ?? []) total.notes.push(`${b.status === "error" ? "⚠" : "·"} ${b.message}`);
      }
      setResult(total); setFile(null);
    } catch (e: any) { setProblem(e.message); } finally { setBusy(null); }
  };
  const matched = file ? spec.fields.map(([label, names]) => [label, names.find((n) => file.rows[0] && n in file.rows[0])] as const) : [];

  return (
    <View style={[s.card, { marginTop: 20 }]}>
      <Text style={s.cardTitle}>Import history from Jobber</Text>
      <Text style={s.muted}>Into {COMPANIES[company].name}. Export each list from Jobber as CSV and import them in order (clients first). Importing the same file again is safe: nothing is duplicated. Old history never creates payouts or tasks, and imported jobs stay out of job-cost reports because Jobber has no cost on them.</Text>
      <View style={[s.rowWrap, { marginTop: 8 }]}>
        {KINDS.map((k) => (
          <Pressable key={k.kind} onPress={() => { setKind(k.kind); setFile(null); setResult(null); }} style={[s.chip, { marginTop: 6 }, kind === k.kind && s.chipOn]}>
            <Text style={[s.chipText, kind === k.kind && s.chipTextOn]}>{k.label}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={[s.statLabel, { marginTop: 8 }]}>In Jobber: {spec.where}</Text>
      {Platform.OS !== "web" ? <Text style={[s.badge, s.notice]}>Use the web app on a computer to import files.</Text> : (
        <Pressable style={s.button} disabled={!!busy} onPress={choose}><Text style={s.buttonText}>Choose {spec.label.slice(3)} CSV…</Text></Pressable>
      )}
      {file && (
        <View style={{ marginTop: 10 }}>
          <Text style={s.body1}>{file.name}: {file.rows.length} rows</Text>
          {matched.map(([label, col]) => (
            <Text key={label} style={[s.statLabel, !col && { color: theme.warn.fg }]}>{label}: {col ? `column "${file.headers.find((h) => norm(h) === col) ?? col}"` : "not found"}</Text>
          ))}
          <Text style={[s.statLabel, { marginTop: 6 }]}>First row: {Object.entries(file.rows[0] ?? {}).filter(([, v]) => v).slice(0, 8).map(([k, v]) => `${k}=${v.slice(0, 30)}`).join(" · ")}</Text>
          <Pressable style={[s.button, busy && { opacity: 0.6 }]} disabled={!!busy} onPress={run}>
            <Text style={s.buttonText}>{busy ?? `Import ${file.rows.length} ${kind}`}</Text>
          </Pressable>
        </View>
      )}
      {busy && !file && <Text style={s.statLabel}>{busy}</Text>}
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
      {result && (
        <View style={{ marginTop: 8 }}>
          <Text style={[s.badge, result.errors ? s.notice : s.good]}>{result.done} imported · {result.skipped} skipped · {result.errors} need a look</Text>
          {result.notes.slice(0, 60).map((n, i) => <Text key={i} style={s.statLabel}>{n}</Text>)}
          {result.notes.length > 60 && <Text style={s.statLabel}>…and {result.notes.length - 60} more</Text>}
        </View>
      )}
    </View>
  );
}
