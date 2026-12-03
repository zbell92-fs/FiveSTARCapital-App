// HQ dashboard (office & owners), Sales page (everyone sees their own; office sees all), My commissions, ops meeting mode.
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Linking, Platform, Pressable, Share, Text, TextInput, View } from "react-native";
import type { S } from "./styles";
import { useTheme } from "./theme";
import { COMPANIES, type CompanySlug } from "./sampleData";
import { companyIdFor } from "./moneyData";
import { addTask, type Person } from "./data";
import {
  FLAGS, addMeetingNote, loadCallList, loadHqJobs, loadHqSummary, loadMeetingNotes, loadMyPayouts, loadRecap, loadSalesLog, loadSalesReport,
  loadStaleDrafts, markCalled, markReceived, recapText, setProjectFlags,
  type CallItem, type Draft, type HqJob, type HqSummary, type LogRow, type MeetingNote, type MyPayout, type SalesRow,
} from "./hqData";

const whole = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const pct = (v: number | null) => (v === null ? "–" : `${(v * 100).toFixed(1)}%`);
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); };
const copyText = async (text: string, title: string) => {
  if (Platform.OS === "web") { try { await (globalThis as any).navigator?.clipboard?.writeText(text); return true; } catch { return false; } }
  await Share.share({ title, message: text }); return true;
};

function Loading({ s, problem }: { s: S; problem: string | null }) {
  const theme = useTheme();
  return <View>{problem ? <Text style={[s.badge, s.warn]}>{problem}</Text> : <ActivityIndicator color={theme.primary} />}</View>;
}

function Tile({ s, label, value, sub, alert }: { s: S; label: string; value: string; sub?: string; alert?: boolean }) {
  const theme = useTheme();
  return (
    <View style={[s.stat, { minWidth: 160 }]}>
      <Text style={s.statLabel}>{label}</Text>
      <Text style={[s.statValue, alert && { color: theme.warn.fg }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      {sub ? <Text style={s.statLabel}>{sub}</Text> : null}
    </View>
  );
}

function FlagChip({ s, flag }: { s: S; flag: string }) {
  const [label, tone] = FLAGS[flag] ?? [flag, "notice"];
  return <Text style={[s.badge, s[tone], { marginTop: 4, marginRight: 6 }]}>{label}</Text>;
}

// ================================================================= HQ
export function HQPage({ s, company, wide, people, onOpenProject }: { s: S; company: CompanySlug; wide: boolean; people: Person[]; onOpenProject: (id: string) => void }) {
  const theme = useTheme();
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [sum, setSum] = useState<HqSummary | null>(null);
  const [jobs, setJobs] = useState<HqJob[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("flagged");
  const [meeting, setMeeting] = useState(false);
  const load = async () => {
    setProblem(null);
    try {
      const id = await companyIdFor(company); setCompanyId(id);
      const [a, b] = await Promise.all([loadHqSummary(id), loadHqJobs(id)]); setSum(a); setJobs(b);
    } catch (e: any) { setProblem(e.message); }
  };
  useEffect(() => { setSum(null); setJobs(null); load(); }, [company]);
  if (!sum || !jobs || !companyId) return <Loading s={s} problem={problem} />;

  const counts: Record<string, number> = {};
  jobs.forEach((j) => j.flags.forEach((f) => (counts[f] = (counts[f] ?? 0) + 1)));
  const shown = jobs.filter((j) => filter === "all" ? true : filter === "flagged" ? j.flags.some((f) => FLAGS[f]?.[1] === "warn") : j.flags.includes(filter));
  if (meeting) return <MeetingMode s={s} company={company} companyId={companyId} jobs={jobs} people={people} wide={wide} onDone={() => { setMeeting(false); load(); }} onOpenProject={onOpenProject} />;

  return (
    <View style={{ maxWidth: 1200 }}>
      <View style={s.titleRow}>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>HQ</Text>
          <Text style={s.muted}>{COMPANIES[company].name} · live from the app</Text>
        </View>
        <Pressable onPress={() => setMeeting(true)} style={s.button}><Text style={s.buttonText}>Start ops meeting</Text></Pressable>
      </View>
      <View style={[s.statRow, { flexWrap: "wrap" }]}>
        <View style={[s.hero, { flex: 1.2, minWidth: 220, marginBottom: 0 }]}>
          <Text style={s.heroLabel}>Open contract value</Text>
          <Text style={s.heroValue} numberOfLines={1} adjustsFontSizeToFit>{whole(sum.open_contract)}</Text>
          <Text style={s.heroSub}>{sum.open_jobs} open job{sum.open_jobs === 1 ? "" : "s"}{sum.on_hold ? ` · ${sum.on_hold} on hold` : ""}</Text>
        </View>
        <Tile s={s} label="Sold this month" value={whole(sum.sold_month)} sub={`${sum.new_jobs_7d} new job${sum.new_jobs_7d === 1 ? "" : "s"} in 7 days`} />
        <Tile s={s} label="Collected this month" value={whole(sum.collected_month)} sub={`${whole(sum.collected_7d)} in 7 days`} />
        <Tile s={s} label="Receivable" value={whole(sum.receivable)} sub={`${sum.open_invoices} open invoice${sum.open_invoices === 1 ? "" : "s"}${sum.invoices_past_due ? ` · ${sum.invoices_past_due} past due` : ""}${sum.not_invoiced ? ` · ${sum.not_invoiced} not invoiced` : ""}`} alert={sum.invoices_past_due > 0} />
      </View>
      <View style={[s.statRow, { flexWrap: "wrap" }]}>
        <Tile s={s} label="Owed to subs" value={whole(sum.owed_subs)} sub={sum.sub_payments_overdue ? `${sum.sub_payments_overdue} past the 7-day rule` : "none overdue"} alert={sum.sub_payments_overdue > 0} />
        <Tile s={s} label="Commissions owed" value={whole(sum.owed_commissions)} />
        <Tile s={s} label="Change orders pending" value={String(sum.pending_cos)} />
        <Tile s={s} label="Active designs" value={String(sum.designs)} sub={`${sum.new_leads_7d} new lead${sum.new_leads_7d === 1 ? "" : "s"} · ${sum.closed_7d} closed in 7 days`} />
      </View>

      <View style={[s.rowWrap, { marginTop: 16 }]}>
        {[["flagged", "Needs attention"], ["all", "All open"], ...Object.keys(FLAGS).filter((f) => counts[f]).map((f) => [f, FLAGS[f][0]])].map(([k, l]) => (
          <Pressable key={k} onPress={() => setFilter(k)} style={[s.chip, filter === k && s.chipOn]}>
            <Text style={[s.chipText, filter === k && s.chipTextOn]}>{l}{counts[k] ? ` · ${counts[k]}` : ""}</Text>
          </Pressable>
        ))}
      </View>
      {wide ? (
        <View style={[s.table, { marginTop: 12 }]}>
          <View style={[s.tr, s.thRow]}>
            {[["Job", 2.2], ["PM / Sales", 1.2], ["Contract", 0.9], ["Cost %", 0.7], ["Paid", 0.9], ["Flags", 2.4]].map(([l, f]) =>
              <Text key={l as string} style={[s.th, { flex: f as number }]}>{l}</Text>)}
          </View>
          {shown.length === 0 && <Text style={[s.muted, { padding: 16 }]}>Nothing here. Nice.</Text>}
          {shown.map((j) => (
            <Pressable key={j.projectId} onPress={() => onOpenProject(j.projectId)} style={({ hovered }: any) => [s.tr, hovered && s.trHover]}>
              <View style={{ flex: 2.2 }}><Text style={s.tdStrong} numberOfLines={1}>#{j.number} {j.client}</Text><Text style={s.tdMuted} numberOfLines={1}>{j.name} · {j.status.replace(/_/g, " ")}</Text></View>
              <View style={{ flex: 1.2 }}><Text style={s.td} numberOfLines={1}>{j.pm ?? "—"}</Text><Text style={s.tdMuted} numberOfLines={1}>{j.salesperson ?? "—"}</Text></View>
              <Text style={[s.td, { flex: 0.9 }]}>{whole(j.contract)}</Text>
              <Text style={[s.td, { flex: 0.7, color: j.costPct !== null && j.costPct > 0.6 ? theme.warn.fg : theme.text }]}>{pct(j.costPct)}</Text>
              <Text style={[s.td, { flex: 0.9 }]}>{whole(j.paid)}</Text>
              <View style={{ flex: 2.4, flexDirection: "row", flexWrap: "wrap" }}>{j.flags.map((f) => <FlagChip key={f} s={s} flag={f} />)}{j.holdReason && j.onHold ? <Text style={s.tdMuted}>{j.holdReason}</Text> : null}</View>
            </Pressable>
          ))}
        </View>
      ) : (
        <View style={{ marginTop: 12 }}>
          {shown.length === 0 && <Text style={s.muted}>Nothing here. Nice.</Text>}
          {shown.map((j) => (
            <Pressable key={j.projectId} onPress={() => onOpenProject(j.projectId)} style={s.card}>
              <View style={s.titleRow}><Text style={s.cardTitle} numberOfLines={1}>#{j.number} {j.client}</Text><Text style={s.muted}>{whole(j.contract)}</Text></View>
              <Text style={s.muted} numberOfLines={1}>{j.name} · PM {j.pm ?? "—"} · cost {pct(j.costPct)}</Text>
              <View style={s.rowWrap}>{j.flags.map((f) => <FlagChip key={f} s={s} flag={f} />)}</View>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

// ================================================================= Ops meeting mode
function MeetingMode({ s, company, companyId, jobs, people, wide, onDone, onOpenProject }:
  { s: S; company: CompanySlug; companyId: string; jobs: HqJob[]; people: Person[]; wide: boolean; onDone: () => void; onOpenProject: (id: string) => void }) {
  const theme = useTheme();
  const started = useMemo(() => iso(new Date()), []);
  const [i, setI] = useState(0);
  const [notes, setNotes] = useState<MeetingNote[]>([]);
  const [draft, setDraft] = useState("");
  const [task, setTask] = useState({ title: "", who: "", due: "" });
  const [hold, setHold] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [recap, setRecap] = useState<string | null>(null);
  const [recipients, setRecipients] = useState<string[]>([]);
  const [missing, setMissing] = useState<string[]>([]);
  const order = useMemo(() => [...jobs].sort((a, b) => (a.pm ?? "zz").localeCompare(b.pm ?? "zz") || a.number - b.number), [jobs]);
  const j = order[i];
  useEffect(() => { loadMeetingNotes(order.map((x) => x.projectId)).then(setNotes).catch(() => setNotes([])); }, [order]);
  useEffect(() => { setDraft(""); setHold(j?.holdReason ?? ""); setTask({ title: "", who: "", due: "" }); setMsg(null); }, [i]);

  const run = async (f: () => Promise<void>, ok: string) => { setMsg(null); try { await f(); setMsg(ok); } catch (e: any) { setMsg(e.message); } };
  const finish = async () => {
    const r = await loadRecap(companyId, started);
    setRecipients(r.recipients); setMissing(r.missing_email);
    setRecap(recapText(COMPANIES[company].name, r, new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })));
  };

  if (recap !== null) {
    const subject = `${COMPANIES[company].name} ops meeting recap`;
    const mailto = `mailto:${recipients.join(",")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(recap)}`;
    return (
      <View style={{ maxWidth: 820 }}>
        <Text style={s.title}>Meeting recap</Text>
        <Text style={s.muted}>No costs, commissions or sub amounts are included. Goes to: {recipients.join(", ") || "nobody yet"}</Text>
        {missing.length > 0 && <Text style={[s.badge, s.notice]}>No email on file for {missing.join(", ")}: add their company email on the Team page.</Text>}
        <TextInput value={recap} onChangeText={setRecap} multiline style={[s.input, { minHeight: 320, fontFamily: Platform.OS === "web" ? "ui-monospace, monospace" : undefined, marginTop: 12 }]} />
        <View style={[s.rowWrap, { marginTop: 12, gap: 8 }]}>
          <Pressable onPress={() => Linking.openURL(mailto)} style={s.button}><Text style={s.buttonText}>Open in email</Text></Pressable>
          <Pressable onPress={async () => setMsg((await copyText(recap, subject)) ? "Copied" : "Couldn't copy")} style={s.buttonGhost}><Text style={s.buttonGhostText}>Copy text</Text></Pressable>
          <Pressable onPress={onDone} style={s.buttonGhost}><Text style={s.buttonGhostText}>Back to HQ</Text></Pressable>
        </View>
        {msg && <Text style={[s.badge, s.good]}>{msg}</Text>}
      </View>
    );
  }
  if (!j) return (
    <View><Text style={s.title}>Ops meeting</Text><Text style={s.muted}>No open jobs to go through.</Text>
      <Pressable onPress={finish} style={[s.button, { marginTop: 12 }]}><Text style={s.buttonText}>End meeting & write recap</Text></Pressable></View>
  );
  const jobNotes = notes.filter((n) => n.projectId === j.projectId);
  return (
    <View style={{ maxWidth: 900 }}>
      <View style={s.titleRow}>
        <View style={{ flex: 1 }}>
          <Text style={s.eyebrow}>Ops meeting · job {i + 1} of {order.length}</Text>
          <Pressable onPress={() => onOpenProject(j.projectId)}><Text style={s.title}>#{j.number} {j.client}</Text></Pressable>
          <Text style={s.muted}>{j.name} · {j.status.replace(/_/g, " ")} · PM {j.pm ?? "none"} · Sales {j.salesperson ?? "none"}{j.subs ? ` · ${j.subs}` : ""}</Text>
        </View>
        <Pressable onPress={onDone}><Text style={s.link}>Leave</Text></Pressable>
      </View>
      <View style={s.rowWrap}>{j.flags.map((f) => <FlagChip key={f} s={s} flag={f} />)}</View>
      <View style={wide ? { flexDirection: "row", gap: 16, marginTop: 12 } : { marginTop: 12 }}>
        <View style={[s.card, wide && { flex: 1 }]}>
          <Text style={s.cardTitle}>Notes</Text>
          <TextInput value={draft} onChangeText={setDraft} placeholder="What's happening on this job?" multiline style={[s.input, { minHeight: 70 }]} placeholderTextColor={theme.textMuted} />
          <Pressable disabled={!draft.trim()} onPress={() => run(async () => { await addMeetingNote(j.projectId, draft); setDraft(""); setNotes(await loadMeetingNotes(order.map((x) => x.projectId))); }, "Note saved")}
            style={[s.buttonGhost, { alignSelf: "flex-start", marginTop: 8 }, !draft.trim() && { opacity: 0.5 }]}><Text style={s.buttonGhostText}>Save note</Text></Pressable>
          {jobNotes.slice(0, 5).map((n) => <Text key={n.id} style={[s.muted, { marginTop: 6 }]}>{n.meetingOn} · {n.author ?? ""}: {n.body}</Text>)}
        </View>
        <View style={[s.card, wide && { flex: 1 }]}>
          <Text style={s.cardTitle}>Action item</Text>
          <TextInput value={task.title} onChangeText={(t) => setTask({ ...task, title: t })} placeholder="e.g. Call HOA about approval" style={s.input} placeholderTextColor={theme.textMuted} />
          <View style={[s.rowWrap, { marginTop: 6 }]}>
            {people.map((p) => (
              <Pressable key={p.id} onPress={() => setTask({ ...task, who: p.id })} style={[s.chip, task.who === p.id && s.chipOn]}><Text style={[s.chipText, task.who === p.id && s.chipTextOn]}>{p.name.split(" ")[0]}</Text></Pressable>
            ))}
          </View>
          <TextInput value={task.due} onChangeText={(t) => setTask({ ...task, due: t })} placeholder="Due (YYYY-MM-DD, optional)" style={[s.input, { marginTop: 6 }]} placeholderTextColor={theme.textMuted} />
          <Pressable disabled={!task.title.trim() || !task.who}
            onPress={() => run(async () => { await addTask({ title: `${task.title.trim()} (#${j.number} ${j.client})`, assigneeId: task.who, dueDate: /^\d{4}-\d{2}-\d{2}$/.test(task.due) ? task.due : undefined, projectId: j.projectId, companyId, source: "meeting" }); setTask({ title: "", who: "", due: "" }); }, "Task created")}
            style={[s.buttonGhost, { alignSelf: "flex-start", marginTop: 8 }, (!task.title.trim() || !task.who) && { opacity: 0.5 }]}><Text style={s.buttonGhostText}>Add task</Text></Pressable>
        </View>
      </View>
      <View style={s.card}>
        <Text style={s.cardTitle}>Status</Text>
        <TextInput value={hold} onChangeText={setHold} placeholder="Hold reason (e.g. waiting on HOA)" style={s.input} placeholderTextColor={theme.textMuted} />
        <View style={[s.rowWrap, { marginTop: 8, gap: 8 }]}>
          {j.onHold
            ? <Pressable onPress={() => run(async () => { await setProjectFlags(j.projectId, { onHold: false }); j.onHold = false; }, "Off hold")} style={s.buttonGhost}><Text style={s.buttonGhostText}>Take off hold</Text></Pressable>
            : <Pressable onPress={() => run(async () => { await setProjectFlags(j.projectId, { onHold: true, reason: hold }); j.onHold = true; j.holdReason = hold; }, "On hold")} style={s.buttonGhost}><Text style={s.buttonGhostText}>Put on hold</Text></Pressable>}
          {!j.readyToClose && <Pressable onPress={() => run(async () => { await setProjectFlags(j.projectId, { ready: true }); j.readyToClose = true; }, "Ready to close: Shamarie has a close-out task")} style={s.buttonGhost}><Text style={s.buttonGhostText}>Ready to close</Text></Pressable>}
        </View>
      </View>
      {msg && <Text style={[s.badge, s.good]}>{msg}</Text>}
      <View style={[s.rowWrap, { marginTop: 12, gap: 8 }]}>
        <Pressable disabled={i === 0} onPress={() => setI(i - 1)} style={[s.buttonGhost, i === 0 && { opacity: 0.5 }]}><Text style={s.buttonGhostText}>‹ Previous</Text></Pressable>
        {i < order.length - 1
          ? <Pressable onPress={() => setI(i + 1)} style={s.button}><Text style={s.buttonText}>Next job ›</Text></Pressable>
          : <Pressable onPress={finish} style={s.button}><Text style={s.buttonText}>End meeting & write recap</Text></Pressable>}
        {i < order.length - 1 && <Pressable onPress={finish}><Text style={[s.link, { padding: 10 }]}>End early</Text></Pressable>}
      </View>
    </View>
  );
}

// ================================================================= Sales
const PERIODS: [string, () => [string, string]][] = [
  ["This month", () => { const d = new Date(); return [iso(new Date(d.getFullYear(), d.getMonth(), 1)), iso(d)]; }],
  ["Last 7 days", () => [daysAgo(6), iso(new Date())]],
  ["Last month", () => { const d = new Date(); return [iso(new Date(d.getFullYear(), d.getMonth() - 1, 1)), iso(new Date(d.getFullYear(), d.getMonth(), 0))]; }],
  ["This year", () => { const d = new Date(); return [iso(new Date(d.getFullYear(), 0, 1)), iso(d)]; }],
];

export function SalesPage({ s, company, wide, onOpenProject }: { s: S; company: CompanySlug; wide: boolean; onOpenProject: (id: string) => void }) {
  const theme = useTheme();
  const [period, setPeriod] = useState(0);
  const [tab, setTab] = useState<"overview" | "calls" | "drafts" | "log">("overview");
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [rows, setRows] = useState<SalesRow[] | null>(null);
  const [calls, setCalls] = useState<CallItem[] | null>(null);
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [log, setLog] = useState<LogRow[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [from, to] = PERIODS[period][1]();
  useEffect(() => { setCompanyId(null); companyIdFor(company).then(setCompanyId).catch((e) => setProblem(e.message)); }, [company]);
  useEffect(() => {
    if (!companyId) return;
    setProblem(null);
    if (tab === "overview") { setRows(null); loadSalesReport(companyId, from, to).then(setRows).catch((e) => setProblem(e.message)); }
    if (tab === "calls") { setCalls(null); loadCallList(companyId).then(setCalls).catch((e) => setProblem(e.message)); }
    if (tab === "drafts") { setDrafts(null); loadStaleDrafts(companyId).then(setDrafts).catch((e) => setProblem(e.message)); }
    if (tab === "log") { setLog(null); loadSalesLog(companyId, from, to).then(setLog).catch((e) => setProblem(e.message)); }
  }, [companyId, tab, period]);

  const tot = (rows ?? []).reduce((a, r) => ({ sold: a.sold + r.soldEstimates + r.soldDesigns, n: a.n + r.sold, open: a.open + r.openValue, quoted: a.quoted + r.quoted, collected: a.collected + r.collected }),
    { sold: 0, n: 0, open: 0, quoted: 0, collected: 0 });
  const printLog = () => { if (Platform.OS === "web") (globalThis as any).print?.(); };

  return (
    <View style={{ maxWidth: 1200 }}>
      <Text style={s.title}>Sales</Text>
      <Text style={s.muted}>{COMPANIES[company].name} · you see your own numbers; the office and owners see everyone.</Text>
      <View style={[s.tabs, { marginTop: 12 }]}>
        {([["overview", "Overview"], ["calls", "Call list"], ["drafts", "Drafts"], ["log", "Sales log"]] as const).map(([k, l]) => (
          <Pressable key={k} onPress={() => setTab(k)} style={[s.tab, tab === k && s.tabOn]}><Text style={[s.tabText, tab === k && s.tabTextOn]}>{l}</Text></Pressable>
        ))}
      </View>
      {(tab === "overview" || tab === "log") && (
        <View style={[s.rowWrap, { marginTop: 8 }]}>
          {PERIODS.map(([l], k) => (
            <Pressable key={l} onPress={() => setPeriod(k)} style={[s.chip, period === k && s.chipOn]}><Text style={[s.chipText, period === k && s.chipTextOn]}>{l}</Text></Pressable>
          ))}
        </View>
      )}
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}

      {tab === "overview" && (!rows ? <ActivityIndicator color={theme.primary} /> : (
        <>
          <View style={[s.statRow, { flexWrap: "wrap" }]}>
            <View style={[s.hero, { flex: 1.2, minWidth: 220, marginBottom: 0 }]}>
              <Text style={s.heroLabel}>Sold</Text>
              <Text style={s.heroValue} numberOfLines={1} adjustsFontSizeToFit>{whole(tot.sold)}</Text>
              <Text style={s.heroSub}>{tot.n} job{tot.n === 1 ? "" : "s"} · {PERIODS[period][0].toLowerCase()}</Text>
            </View>
            <Tile s={s} label="Quotes sent" value={String(tot.quoted)} />
            <Tile s={s} label="Open quotes" value={whole(tot.open)} />
            <Tile s={s} label="Collected" value={whole(tot.collected)} />
          </View>
          {rows.length === 0 && <Text style={[s.muted, { marginTop: 12 }]}>No salespeople to show.</Text>}
          {rows.map((r) => {
            const sold = r.soldEstimates + r.soldDesigns;
            const goalPct = r.goal ? Math.min(1, sold / r.goal) : null;
            return (
              <View key={r.profileId} style={s.card}>
                <View style={s.titleRow}><Text style={s.cardTitle}>{r.name}</Text><Text style={s.cardTitle}>{whole(sold)}</Text></View>
                {goalPct !== null && (
                  <View style={{ height: 8, borderRadius: 4, backgroundColor: theme.border, marginVertical: 6, overflow: "hidden" }}>
                    <View style={{ width: `${goalPct * 100}%`, height: 8, backgroundColor: theme.primary }} />
                  </View>
                )}
                <Text style={s.muted}>
                  {r.sold} sold · {r.quoted} quoted · {r.leads} leads · close rate {r.closeRate === null ? "–" : `${Math.round(r.closeRate * 100)}%`}
                  {r.sold ? ` · avg ${whole(r.avgSale)}` : ""}{r.avgDaysToClose !== null ? ` · ${r.avgDaysToClose} days to close` : ""}
                </Text>
                <Text style={s.muted}>Estimates {whole(r.soldEstimates)} · Designs {whole(r.soldDesigns)} · {r.openQuotes} open quote{r.openQuotes === 1 ? "" : "s"} ({whole(r.openValue)}){r.goal ? ` · goal ${whole(r.goal)}` : ""}</Text>
              </View>
            );
          })}
        </>
      ))}

      {tab === "calls" && (!calls ? <ActivityIndicator color={theme.primary} /> : (
        <>
          {([["recent", "Sent in the last 30 days"], ["going_cold", "Going cold (30+ days)"], ["design_no_build", "Design sold, no build quote yet"]] as const).map(([g, label]) => {
            const list = calls.filter((c) => c.group === g);
            if (!list.length) return null;
            return (
              <View key={g} style={{ marginTop: 14 }}>
                <Text style={s.eyebrow}>{label} · {list.length}</Text>
                {list.map((c) => (
                  <View key={(c.quoteId ?? c.projectId) + g} style={[s.card, s.titleRow]}>
                    {c.quoteId ? (
                      <Pressable onPress={async () => { const now = !c.calledAt; await markCalled(c.quoteId!, now); setCalls(calls.map((x) => x === c ? { ...x, calledAt: now ? new Date().toISOString() : undefined } : x)); }}
                        style={[s.checkbox, c.calledAt && s.checkboxOn]}>{c.calledAt ? <Text style={s.checkmark}>✓</Text> : null}</Pressable>
                    ) : <View style={{ width: 22 }} />}
                    <Pressable onPress={() => onOpenProject(c.projectId)} style={{ flex: 1, marginLeft: 10 }}>
                      <Text style={s.cardTitle} numberOfLines={1}>{c.client} · {whole(c.amount)}</Text>
                      <Text style={s.muted} numberOfLines={1}>{c.title} · {c.ageDays} days{c.salesperson ? ` · ${c.salesperson}` : ""}{c.calledAt ? " · called this week" : ""}</Text>
                    </Pressable>
                    {c.phone ? <Pressable onPress={() => Linking.openURL(`tel:${c.phone}`)}><Text style={s.link}>Call</Text></Pressable> : null}
                  </View>
                ))}
              </View>
            );
          })}
          {calls.length === 0 && <Text style={[s.muted, { marginTop: 12 }]}>No open quotes to follow up.</Text>}
        </>
      ))}

      {tab === "drafts" && (!drafts ? <ActivityIndicator color={theme.primary} /> : (
        <View style={{ marginTop: 12 }}>
          {drafts.length === 0 && <Text style={s.muted}>No drafts waiting.</Text>}
          {drafts.map((d) => (
            <Pressable key={d.projectId + d.days} onPress={() => onOpenProject(d.projectId)} style={s.card}>
              <View style={s.titleRow}><Text style={s.cardTitle} numberOfLines={1}>{d.client}</Text><Text style={[s.badge, { marginTop: 0 }, d.days > 7 ? s.warn : s.notice]}>{d.days} days</Text></View>
              <Text style={s.muted}>{d.title} · {whole(d.amount)}{d.salesperson ? ` · ${d.salesperson}` : ""}</Text>
            </Pressable>
          ))}
        </View>
      ))}

      {tab === "log" && (!log ? <ActivityIndicator color={theme.primary} /> : (
        <View style={{ marginTop: 12 }}>
          <View style={s.titleRow}>
            <Text style={s.muted}>{from} to {to} · no commission amounts</Text>
            {Platform.OS === "web" && <Pressable onPress={printLog}><Text style={s.link}>Print</Text></Pressable>}
          </View>
          {["Salespeople", "Project managers"].map((role) => {
            const list = log.filter((l) => l.role === role);
            if (!list.length) return null;
            const people = [...new Set(list.map((l) => l.person ?? "Unassigned"))];
            return (
              <View key={role} style={{ marginTop: 12 }}>
                <Text style={s.eyebrow}>{role}</Text>
                {people.map((p) => {
                  const mine = list.filter((l) => (l.person ?? "Unassigned") === p);
                  return (
                    <View key={p} style={s.card}>
                      <View style={s.titleRow}><Text style={s.cardTitle}>{p}</Text><Text style={s.cardTitle}>{whole(mine.reduce((a, l) => a + l.amount, 0))}</Text></View>
                      {mine.map((l, k) => (
                        <View key={k} style={[s.titleRow, { marginTop: 4 }]}>
                          <Text style={[s.muted, { flex: 1 }]} numberOfLines={1}>{l.soldOn} · {l.client} · {l.title} · {l.kind}</Text>
                          <Text style={s.muted}>{whole(l.amount)}</Text>
                        </View>
                      ))}
                    </View>
                  );
                })}
              </View>
            );
          })}
          {log.length === 0 && <Text style={s.muted}>Nothing sold in this period.</Text>}
        </View>
      ))}
    </View>
  );
}

// ================================================================= My commissions
const KIND: Record<string, string> = {
  sales_commission: "Sales commission", pm_commission: "PM commission", co_commission: "Change order commission", co_bonus: "Month-end CO bonus",
  design_payout: "Design", planting_plan: "Planting plan", advance: "Advance", clawback: "Clawback", backcharge: "Back-charge", sub_payment: "Sub payment",
};
const STAGE: Record<string, string> = { pending_trigger: "Not earned yet", awaiting_pm: "Waiting on PM", awaiting_office: "Waiting on office", approved: "Approved, to be paid", paid: "Paid" };

export function MyCommissionsPage({ s, company }: { s: S; company: CompanySlug }) {
  const theme = useTheme();
  const [rows, setRows] = useState<MyPayout[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [show, setShow] = useState<"open" | "paid">("open");
  const load = () => loadMyPayouts().then(setRows).catch((e) => setProblem(e.message));
  useEffect(() => { load(); }, []);
  if (!rows) return <Loading s={s} problem={problem} />;
  const here = rows.filter((r) => !r.company || r.company === company);
  const sum = (f: (r: MyPayout) => boolean) => here.filter(f).reduce((a, r) => a + r.amount, 0);
  const pending = sum((r) => r.status === "pending_trigger");
  const due = sum((r) => ["awaiting_pm", "awaiting_office", "approved"].includes(r.status));
  const yearStart = `${new Date().getFullYear()}-01-01`;
  const paidYear = sum((r) => r.status === "paid" && (r.paidAt ?? "") >= yearStart);
  const notReceived = here.filter((r) => r.status === "paid" && !r.receivedAt);
  const list = here.filter((r) => (show === "open" ? r.status !== "paid" : r.status === "paid"));
  const groups = new Map<string, MyPayout[]>();
  list.forEach((r) => { const k = r.project ?? "Other"; groups.set(k, [...(groups.get(k) ?? []), r]); });

  return (
    <View style={{ maxWidth: 900 }}>
      <Text style={s.title}>My commissions</Text>
      <Text style={s.muted}>{COMPANIES[company].name} · every payment the app has queued for you, by job.</Text>
      <View style={[s.statRow, { flexWrap: "wrap" }]}>
        <View style={[s.hero, { flex: 1.2, minWidth: 220, marginBottom: 0 }]}>
          <Text style={s.heroLabel}>Earned, to be paid</Text>
          <Text style={s.heroValue} numberOfLines={1} adjustsFontSizeToFit>{whole(due)}</Text>
          <Text style={s.heroSub}>waiting on PM, office or check run</Text>
        </View>
        <Tile s={s} label="Coming when the job hits a milestone" value={whole(pending)} />
        <Tile s={s} label={`Paid in ${new Date().getFullYear()}`} value={whole(paidYear)} />
      </View>
      {notReceived.length > 0 && <Text style={[s.badge, s.notice, { marginTop: 12 }]}>{notReceived.length} paid item{notReceived.length === 1 ? "" : "s"} not marked received yet: tick them under Paid when the money arrives.</Text>}
      <View style={[s.tabs, { marginTop: 12 }]}>
        {(["open", "paid"] as const).map((k) => (
          <Pressable key={k} onPress={() => setShow(k)} style={[s.tab, show === k && s.tabOn]}><Text style={[s.tabText, show === k && s.tabTextOn]}>{k === "open" ? "Not paid yet" : "Paid"}</Text></Pressable>
        ))}
      </View>
      {list.length === 0 && <Text style={[s.muted, { marginTop: 12 }]}>{show === "open" ? "Nothing waiting." : "Nothing paid yet."}</Text>}
      {[...groups.entries()].map(([job, items]) => (
        <View key={job} style={s.card}>
          <View style={s.titleRow}><Text style={[s.cardTitle, { flex: 1 }]} numberOfLines={1}>{job}</Text><Text style={s.cardTitle}>{whole(items.reduce((a, r) => a + r.amount, 0))}</Text></View>
          {items.map((r) => (
            <View key={r.id} style={[s.titleRow, { marginTop: 6 }]}>
              <View style={{ flex: 1 }}>
                <Text style={[s.td, r.amount < 0 && { color: theme.warn.fg }]}>{KIND[r.kind] ?? r.kind}{r.trigger ? ` · ${r.trigger.replace(/_/g, " ")}` : ""} · {whole(r.amount)}</Text>
                <Text style={s.tdMuted}>
                  {r.status === "paid" ? `Paid ${r.paidAt?.slice(0, 10) ?? ""}${r.paidMethod === "check" && r.checkNumber ? ` · check #${r.checkNumber}` : r.paidMethod ? ` · ${r.paidMethod.toUpperCase()}` : ""}` : STAGE[r.status] ?? r.status}
                  {r.note ? ` · ${r.note}` : ""}
                </Text>
              </View>
              {r.status === "paid" && (
                <Pressable onPress={async () => { try { await markReceived(r.id, !r.receivedAt); load(); } catch (e: any) { setProblem(e.message); } }} style={[s.chip, r.receivedAt && s.chipOn]}>
                  <Text style={[s.chipText, r.receivedAt && s.chipTextOn]}>{r.receivedAt ? "Received ✓" : "Mark received"}</Text>
                </Pressable>
              )}
            </View>
          ))}
        </View>
      ))}
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
    </View>
  );
}
