// Job cost panel (per project) and the company work-in-progress report.
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import type { S } from "./styles";
import { useTheme, type Theme } from "./theme";
import { COMPANIES, type CompanySlug } from "./sampleData";
import { QuickBooksCard } from "./QuickBooks";
import { companyIdFor, costPicture, loadCostSummary, loadSalesGoals, loadWip, setSalesGoal, type CostSummary, type GoalRow } from "./moneyData";

const whole = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const pct = (v: number | null) => (v === null ? "–" : `${(v * 100).toFixed(1)}%`);
const costColor = (t: Theme, v: number | null) => (v === null ? t.text : v < 0.52 ? t.good.fg : v <= 0.6 ? t.notice.fg : t.warn.fg);

export function CostPanel({ s, projectId, canEdit }: { s: S; projectId: string; canEdit: boolean }) {
  const theme = useTheme();
  const [c, setC] = useState<CostSummary | null | undefined>(undefined);
  useEffect(() => { if (canEdit) loadCostSummary(projectId).then(setC).catch(() => setC(null)); else setC(null); }, [projectId, canEdit]);
  if (c === undefined) return <ActivityIndicator color={theme.primary} />;
  if (!c || !c.contract) return <Text style={s.muted}>{canEdit ? "Job cost shows once the quote is sold." : "Sample preview: sign in to see job cost."}</Text>;
  const p = costPicture(c);
  const tiles: [string, string, string?][] = [
    ["Contract (with change orders)", whole(p.revised)], ["Estimated cost", whole(p.estCost)], ["Committed to subs & receipts", whole(p.committed)],
    ["Cost incurred", whole(p.incurred)], ["Paid out", whole(p.paid)], ["Forecast profit", whole(p.profit)],
  ];
  return (
    <View style={s.card}>
      <View style={s.titleRow}>
        <Text style={s.cardTitle}>Job cost</Text>
        <Text style={[s.badge, { marginTop: 0 }, p.fadePoints > 2 ? s.warn : p.fadePoints > 0.5 ? s.notice : s.good]}>
          {p.fadePoints > 0.05 ? `Margin down ${p.fadePoints.toFixed(1)} pts since sale` : "On estimate"}
        </Text>
      </View>
      <View style={[s.ledgerGrid, { marginTop: 8 }]}>
        {tiles.map(([l, v]) => (
          <View key={l} style={s.ledgerCell}><Text style={s.statLabel}>{l}</Text><Text style={s.ledgerValue}>{v}</Text></View>
        ))}
        <View style={s.ledgerCell}>
          <Text style={s.statLabel}>Cost % at sale → now</Text>
          <Text style={s.ledgerValue}>
            <Text style={{ color: costColor(theme, p.saleCostPct) }}>{pct(p.saleCostPct)}</Text> → <Text style={{ color: costColor(theme, p.forecastCostPct), fontWeight: "800" }}>{pct(p.forecastCostPct)}</Text>
          </Text>
        </View>
        <View style={s.ledgerCell}><Text style={s.statLabel}>Billing</Text>
          <Text style={[s.ledgerValue, { color: p.overUnder < 0 ? theme.warn.fg : theme.text }]}>{p.overUnder >= 0 ? `Over-billed ${whole(p.overUnder)}` : `Under-billed ${whole(-p.overUnder)}`}</Text>
        </View>
      </View>
      {c.pendingCoCost > 0 && <Text style={s.statLabel}>Includes {whole(c.pendingCoCost)} of draft change order cost in the forecast.</Text>}
    </View>
  );
}

export function ReportsPage({ s, company, canEdit, isAdmin, onOpenProject }: { s: S; company: CompanySlug; canEdit: boolean; isAdmin?: boolean; onOpenProject: (id: string) => void }) {
  const theme = useTheme();
  const [rows, setRows] = useState<Awaited<ReturnType<typeof loadWip>> | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (!canEdit) { setRows([]); return; }
    setRows(null);
    companyIdFor(company).then(loadWip).then(setRows).catch((e) => setProblem(e.message));
  }, [company, canEdit]);
  if (!canEdit) return <Text style={[s.badge, s.notice]}>Sample preview: sign in to see reports.</Text>;
  if (!rows) return <View><ActivityIndicator color={theme.primary} />{problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}</View>;
  const list = rows.map((r) => ({ r, p: costPicture(r) })).sort((a, b) => a.p.overUnder - b.p.overUnder);
  const tot = list.reduce((a, { p }) => ({ revised: a.revised + p.revised, earned: a.earned + p.earned, billed: a.billed + p.billed, profit: a.profit + p.profit, cost: a.cost + p.forecastCost }),
    { revised: 0, earned: 0, billed: 0, profit: 0, cost: 0 });
  return (
    <View style={{ maxWidth: 1200 }}>
      <Text style={s.title}>Work in progress</Text>
      <Text style={s.muted}>{COMPANIES[company].name} · active jobs. Percent complete = cost incurred ÷ forecast cost. Under-billed jobs (top) mean work done that hasn't been billed yet.</Text>
      <View style={[s.statRow, { flexWrap: "wrap" }]}>
        <View style={[s.hero, { flex: 1.2, minWidth: 220, marginBottom: 0 }]}>
          <Text style={s.heroLabel}>Active contract value</Text>
          <Text style={s.heroValue} numberOfLines={1} adjustsFontSizeToFit>{whole(tot.revised)}</Text>
          <Text style={s.heroSub}>{list.length} active job{list.length === 1 ? "" : "s"}</Text>
        </View>
        <View style={[s.stat, { minWidth: 150 }]}><Text style={s.statLabel}>Forecast profit</Text><Text style={s.statValue}>{whole(tot.profit)}</Text><Text style={s.statLabel}>cost {pct(tot.revised ? tot.cost / tot.revised : null)}</Text></View>
        <View style={[s.stat, { minWidth: 150 }]}><Text style={s.statLabel}>Over / under billed</Text>
          <Text style={[s.statValue, tot.billed - tot.earned < 0 && { color: theme.warn.fg }]}>{whole(tot.billed - tot.earned)}</Text></View>
      </View>
      <View style={[s.table, { marginTop: 12 }]}>
        <View style={[s.tr, s.thRow]}>
          {[["Job", 2.2], ["Contract", 1], ["Cost %", 0.8], ["Fade", 0.7], ["Complete", 0.8], ["Earned", 1], ["Billed", 1], ["Over/under", 1.1]].map(([l, f]) =>
            <Text key={l as string} style={[s.th, { flex: f as number }]}>{l}</Text>)}
        </View>
        {list.length === 0 && <Text style={[s.muted, { padding: 16 }]}>No active jobs.</Text>}
        {list.map(({ r, p }) => (
          <Pressable key={r.projectId} onPress={() => onOpenProject(r.projectId)} style={({ hovered }: any) => [s.tr, hovered && s.trHover]}>
            <View style={{ flex: 2.2 }}><Text style={s.tdStrong} numberOfLines={1}>{r.client}</Text><Text style={s.tdMuted} numberOfLines={1}>{r.name}</Text></View>
            <Text style={[s.td, { flex: 1 }]}>{whole(p.revised)}</Text>
            <Text style={[s.td, { flex: 0.8, color: costColor(theme, p.forecastCostPct) }]}>{pct(p.forecastCostPct)}</Text>
            <Text style={[s.td, { flex: 0.7, color: p.fadePoints > 2 ? theme.warn.fg : theme.text }]}>{p.fadePoints > 0.05 ? `-${p.fadePoints.toFixed(1)}` : "0"}</Text>
            <Text style={[s.td, { flex: 0.8 }]}>{Math.round(p.pctComplete * 100)}%</Text>
            <Text style={[s.td, { flex: 1 }]}>{whole(p.earned)}</Text>
            <Text style={[s.td, { flex: 1 }]}>{whole(p.billed)}</Text>
            <Text style={[s.tdStrong, { flex: 1.1, color: p.overUnder < 0 ? theme.warn.fg : theme.text }]}>{p.overUnder < 0 ? `Under ${whole(-p.overUnder)}` : `Over ${whole(p.overUnder)}`}</Text>
          </Pressable>
        ))}
      </View>
      <SalesGoals s={s} company={company} isAdmin={!!isAdmin} />
      <QuickBooksCard s={s} company={company} isAdmin={!!isAdmin} />
    </View>
  );
}

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;

/** Monthly sales goals (set by Tim) against what each salesperson sold. */
function SalesGoals({ s, company, isAdmin }: { s: S; company: CompanySlug; isAdmin: boolean }) {
  const theme = useTheme();
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [rows, setRows] = useState<GoalRow[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [editing, setEditing] = useState<Record<string, string>>({});
  const key = monthKey(month);
  const load = () => { setRows(null); setProblem(null); companyIdFor(company).then((id) => loadSalesGoals(id, key)).then(setRows).catch((e) => setProblem(e.message)); };
  useEffect(load, [company, key]);
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  const save = async (r: GoalRow) => {
    const raw = (editing[r.profileId] ?? "").replace(/[$,\s]/g, "");
    const amount = raw === "" ? null : Math.round(Number(raw) * 100);
    if (amount !== null && (!isFinite(amount) || amount < 0)) { setProblem("Enter a dollar amount"); return; }
    try { await setSalesGoal(await companyIdFor(company), r.profileId, key, amount); setEditing((e) => { const n = { ...e }; delete n[r.profileId]; return n; }); load(); }
    catch (e: any) { setProblem(e.message); }
  };
  const tot = (rows ?? []).reduce((a, r) => ({ goal: a.goal + (r.goal ?? 0), sold: a.sold + r.sold }), { goal: 0, sold: 0 });
  return (
    <View style={{ marginTop: 28 }}>
      <View style={s.titleRow}>
        <Text style={s.title}>Sales vs goal</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Pressable onPress={() => shift(-1)}><Text style={[s.badge, { marginTop: 0 }]}>‹</Text></Pressable>
          <Text style={s.tdStrong}>{month.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</Text>
          <Pressable onPress={() => shift(1)}><Text style={[s.badge, { marginTop: 0 }]}>›</Text></Pressable>
        </View>
      </View>
      <Text style={s.muted}>Sold = contract value of jobs sold that month. {isAdmin ? "Type a goal and press Save; clear it to remove." : "Goals are set by Tim."}</Text>
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
      {!rows ? <ActivityIndicator color={theme.primary} /> : (
        <View style={[s.table, { marginTop: 12 }]}>
          <View style={[s.tr, s.thRow]}>
            {[["Salesperson", 1.6], ["Goal", 1.2], ["Sold", 1], ["Progress", 1.4]].map(([l, f]) => <Text key={l as string} style={[s.th, { flex: f as number }]}>{l}</Text>)}
          </View>
          {rows.length === 0 && <Text style={[s.muted, { padding: 16 }]}>No active salespeople for this company.</Text>}
          {[...rows, ...(rows.length > 1 ? [{ profileId: "total", name: "Team", goal: tot.goal || null, sold: tot.sold }] : [])].map((r) => {
            const ratio = r.goal ? r.sold / r.goal : null;
            const isTotal = r.profileId === "total";
            return (
              <View key={r.profileId} style={s.tr}>
                <Text style={[s.tdStrong, { flex: 1.6 }]} numberOfLines={1}>{r.name}</Text>
                <View style={{ flex: 1.2, flexDirection: "row", alignItems: "center", gap: 6 }}>
                  {isAdmin && !isTotal ? <>
                    <TextInput style={[s.input, { flex: 1, marginTop: 0, minWidth: 80 }]} keyboardType="numeric" placeholder="No goal" placeholderTextColor={theme.textMuted}
                      value={editing[r.profileId] ?? (r.goal !== null ? String(r.goal / 100) : "")}
                      onChangeText={(v) => setEditing((e) => ({ ...e, [r.profileId]: v }))} onSubmitEditing={() => save(r)} />
                    {editing[r.profileId] !== undefined && <Pressable onPress={() => save(r)}><Text style={[s.badge, s.good, { marginTop: 0 }]}>Save</Text></Pressable>}
                  </> : <Text style={s.td}>{r.goal !== null ? whole(r.goal) : "–"}</Text>}
                </View>
                <Text style={[s.td, { flex: 1 }]}>{whole(r.sold)}</Text>
                <View style={{ flex: 1.4, justifyContent: "center" }}>
                  {ratio === null ? <Text style={s.tdMuted}>No goal</Text> : <>
                    <View style={{ height: 8, borderRadius: 4, backgroundColor: theme.border, overflow: "hidden" }}>
                      <View style={{ height: 8, width: `${Math.min(100, ratio * 100)}%`, backgroundColor: ratio >= 1 ? theme.good.fg : theme.primary }} />
                    </View>
                    <Text style={s.tdMuted}>{Math.round(ratio * 100)}%</Text>
                  </>}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}
