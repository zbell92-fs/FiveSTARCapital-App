// QuickBooks export: each company has its own QuickBooks file, so exports are always for the company you're viewing.
import { useEffect, useState } from "react";
import { ActivityIndicator, Platform, Pressable, Share, Text, TextInput, View } from "react-native";
import type { S } from "./styles";
import { useTheme } from "./theme";
import { COMPANIES, type CompanySlug } from "./sampleData";
import { supabase } from "./supabase";
import { companyIdFor } from "./moneyData";

type Row = Record<string, any>;
const must = <T,>(r: { data: T; error: any }): T => { if (r.error) throw new Error(r.error.message); return r.data; };

const FILES: { kind: string; label: string; help: string; marks: boolean }[] = [
  { kind: "customers", label: "Customers", help: "Clients with a job at this company. Import first.", marks: false },
  { kind: "vendors", label: "Vendors", help: "Subs and commission payees (1099).", marks: false },
  { kind: "invoices", label: "Invoices", help: "One paid invoice per client payment received.", marks: true },
  { kind: "payments", label: "Payments list", help: "Same payments with method, for matching bank deposits.", marks: false },
  { kind: "bills", label: "Bills", help: "Sub payments and commissions paid (check # as bill no.).", marks: true },
  { kind: "credits", label: "Vendor credits", help: "Clawbacks and back-charges.", marks: true },
];
const ACCOUNTS: [string, string, string][] = [
  ["income", "qb_income_account", "Install income account"], ["design_income", "qb_design_income_account", "Design income account"],
  ["item", "qb_item_name", "Install product/service"], ["design_item", "qb_design_item_name", "Design product/service"],
  ["sub", "qb_sub_account", "Subcontractor expense"], ["commission", "qb_commission_account", "Commission expense"],
  ["design_cost", "qb_design_cost_account", "Designer payouts"], ["advance", "qb_advance_account", "Advances (asset)"],
];

const csv = (rows: string[][]) => rows.map((r) => r.map((v) => (/[",\n]/.test(v ?? "") ? `"${(v ?? "").replace(/"/g, '""')}"` : v ?? "")).join(",")).join("\r\n");
async function deliver(name: string, text: string) {
  if (Platform.OS === "web") {
    const url = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  } else await Share.share({ title: name, message: text });
}
const iso = (d: Date) => d.toISOString().slice(0, 10);

export function QuickBooksCard({ s, company, isAdmin }: { s: S; company: CompanySlug; isAdmin: boolean }) {
  const theme = useTheme();
  const now = new Date();
  const [from, setFrom] = useState(iso(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [to, setTo] = useState(iso(now));
  const [onlyNew, setOnlyNew] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [acct, setAcct] = useState<Row | null>(null);
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [history, setHistory] = useState<Row[]>([]);

  const load = async () => {
    const id = await companyIdFor(company);
    const ok = must(await supabase.rpc("can_export_books", { p_company: id })) as boolean;
    setAllowed(ok);
    if (!ok) return;
    setAcct(must(await supabase.from("companies").select(ACCOUNTS.map((a) => a[1]).join(", ")).eq("id", id).single()) as Row);
    setHistory(must(await supabase.from("qb_exports").select("kind, row_count, created_at, from_date, to_date").eq("company_id", id).order("created_at", { ascending: false }).limit(5)) as Row[]);
  };
  useEffect(() => { setMsg(null); load().catch((e) => setMsg({ text: e.message, bad: true })); }, [company]);

  if (allowed === null) return <ActivityIndicator color={theme.primary} />;
  if (!allowed) return null;

  const run = async (kind: string, marks: boolean) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return setMsg({ text: "Dates should look like 2026-12-01", bad: true });
    setBusy(kind); setMsg(null);
    try {
      const id = await companyIdFor(company);
      const rows = must(await supabase.rpc("qb_export", { p_company: id, p_kind: kind, p_from: from, p_to: to, p_only_new: onlyNew, p_mark: marks && onlyNew })) as string[][];
      if (rows.length <= 1) setMsg({ text: `No ${kind} in that range${onlyNew && marks ? " that haven't been exported already" : ""}.` });
      else { await deliver(`${company}-${kind}-${from}-to-${to}.csv`, csv(rows)); setMsg({ text: `${rows.length - 1} ${kind} exported.` }); }
      await load();
    } catch (e: any) { setMsg({ text: e.message, bad: true }); } finally { setBusy(null); }
  };
  const saveAccounts = async () => {
    try {
      const id = await companyIdFor(company);
      must(await supabase.rpc("set_qb_accounts", { p_company: id, p: Object.fromEntries(ACCOUNTS.map(([k, col]) => [k, acct?.[col] ?? ""])) }));
      setMsg({ text: "QuickBooks names saved" });
    } catch (e: any) { setMsg({ text: e.message, bad: true }); }
  };

  return (
    <View style={{ marginTop: 28 }}>
      <Text style={s.title}>QuickBooks</Text>
      <Text style={s.muted}>Exports for {COMPANIES[company].name}'s own QuickBooks file only. In QuickBooks Online: Settings ⚙ → Import data → pick the type → upload the file. Import customers and vendors before invoices and bills.</Text>
      <View style={[s.row, { flexWrap: "wrap", alignItems: "center" }]}>
        <Text style={s.statLabel}>From</Text>
        <TextInput style={[s.input, { maxWidth: 140 }]} value={from} onChangeText={setFrom} placeholder="YYYY-MM-DD" placeholderTextColor={theme.textMuted} />
        <Text style={s.statLabel}>to</Text>
        <TextInput style={[s.input, { maxWidth: 140 }]} value={to} onChangeText={setTo} placeholder="YYYY-MM-DD" placeholderTextColor={theme.textMuted} />
        <Pressable onPress={() => setOnlyNew(!onlyNew)} style={[s.chip, onlyNew && s.chipOn]}>
          <Text style={[s.chipText, onlyNew && s.chipTextOn]}>Only what hasn't been exported yet</Text>
        </Pressable>
      </View>
      <View style={[s.rowWrap, { marginTop: 8 }]}>
        {FILES.map((f) => (
          <View key={f.kind} style={[s.card, { minWidth: 220, flex: 1, marginRight: 8 }]}>
            <Text style={s.cardTitle}>{f.label}</Text>
            <Text style={s.statLabel}>{f.help}</Text>
            <Pressable style={[s.button, busy === f.kind && { opacity: 0.6 }]} disabled={!!busy} onPress={() => run(f.kind, f.marks)}>
              <Text style={s.buttonText}>{busy === f.kind ? "Exporting…" : "Download CSV"}</Text>
            </Pressable>
          </View>
        ))}
      </View>
      {msg && <Text style={[s.badge, msg.bad ? s.warn : s.good]}>{msg.text}</Text>}
      {history.length > 0 && <Text style={s.statLabel}>Recent: {history.map((h) => `${h.kind} (${h.row_count}) ${new Date(h.created_at).toLocaleDateString()}`).join(" · ")}</Text>}
      {isAdmin && acct && (
        <View style={[s.card, { marginTop: 12 }]}>
          <Text style={s.cardTitle}>Account names in this company's QuickBooks</Text>
          <Text style={s.statLabel}>Must match the names in your chart of accounts and products/services exactly.</Text>
          <View style={[s.rowWrap, { marginTop: 6 }]}>
            {ACCOUNTS.map(([, col, label]) => (
              <View key={col} style={{ minWidth: 220, flex: 1, marginRight: 8, marginTop: 6 }}>
                <Text style={s.statLabel}>{label}</Text>
                <TextInput style={[s.input, { marginTop: 2 }]} value={acct[col] ?? ""} onChangeText={(v) => setAcct({ ...acct, [col]: v })} />
              </View>
            ))}
          </View>
          <Pressable style={s.button} onPress={saveAccounts}><Text style={s.buttonText}>Save names</Text></Pressable>
        </View>
      )}
    </View>
  );
}
