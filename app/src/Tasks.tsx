// Every task this person can see for the selected company (their own and ones they assigned; admins see all), grouped by
// due date, with filters and an add form. Uses the shared tasks table and helpers (addTask, setTaskDone).
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import type { S } from "./styles";
import { useTheme } from "./theme";
import type { CompanySlug } from "./sampleData";
import { addTask, setTaskDone, type Me, type Person } from "./data";
import { companyId, dayKey, loadCompanyTasks, loadProjectPicks, todayKey, type CompanyTask, type ProjectPick } from "./listData";

type Scope = "mine" | "all";
type When = "any" | "overdue" | "today" | "week" | "later" | "none";
const WHEN: [When, string][] = [["any", "Any date"], ["overdue", "Overdue"], ["today", "Today"], ["week", "This week"], ["later", "Later"], ["none", "No date"]];
const SOURCE_LABEL: Record<string, string> = {
  manual: "Manual", meeting: "Ops meeting", consult: "Consultation", lead_alert: "Lead alert", co_flagged: "Flagged CO",
  quote_followup: "Quote follow-up", followup: "Follow-up", portal: "Client portal", compliance: "Compliance", warranty: "Warranty",
  sub_pay_overdue: "Sub payment overdue", job_walk: "Job walk", intake: "New request", closeout: "Close-out", issue: "Issue",
  contract_signed: "Contract signed",
};
const sourceLabel = (x: string) => SOURCE_LABEL[x] ?? x.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const plusDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return dayKey(d); };
const fmtDue = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

const bucket = (t: CompanyTask, today: string, weekEnd: string): When =>
  !t.dueDate ? "none" : t.dueDate < today ? "overdue" : t.dueDate === today ? "today" : t.dueDate <= weekEnd ? "week" : "later";

export function TasksPage({ s, company, wide, me, people, canEdit, onOpenProject, sample }:
  { s: S; company: CompanySlug; wide: boolean; me: Me | null; people: Person[]; canEdit: boolean;
    onOpenProject: (projectId: string) => void; sample?: boolean }) {
  const theme = useTheme();
  const isAdmin = !!me?.roles.includes("admin");
  const [scope, setScope] = useState<Scope>("mine");
  const [done, setDone] = useState(false);
  const [when, setWhen] = useState<When>("any");
  const [source, setSource] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [tasks, setTasks] = useState<CompanyTask[]>([]);
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    if (sample) return;
    setLoading(true); setProblem(null);
    try { setTasks(await loadCompanyTasks(company, done)); } catch (e: any) { setProblem(e?.message ?? String(e)); } finally { setLoading(false); }
  }, [company, done, sample]);
  useEffect(() => { load(); }, [load]);

  const today = todayKey(), weekEnd = plusDays(7);
  const scoped = useMemo(() => tasks.filter((t) => (done ? t.status === "done" : t.status === "open")
    && (scope === "all" || !me || t.assigneeId === me.id)), [tasks, done, scope, me]);
  const sources = [...new Set(scoped.map((t) => t.source))].sort();
  const q = query.trim().toLowerCase();
  const shown = scoped.filter((t) => (when === "any" || bucket(t, today, weekEnd) === when) && (!source || t.source === source)
    && (!q || `${t.title} ${t.client ?? ""} ${t.projectName ?? ""} ${t.assignee}`.toLowerCase().includes(q)));
  const count = (w: When) => scoped.filter((t) => (w === "any" || bucket(t, today, weekEnd) === w) && (!source || t.source === source)).length;

  // Group by due date (done tasks: most recent first).
  const groups = useMemo(() => {
    const m = new Map<string, CompanyTask[]>();
    for (const t of shown) { const k = t.dueDate ?? "none"; m.set(k, [...(m.get(k) ?? []), t]); }
    const keys = [...m.keys()].sort((a, b) => (a === "none" ? 1 : b === "none" ? -1 : done ? b.localeCompare(a) : a.localeCompare(b)));
    return keys.map((k) => ({ key: k, tasks: m.get(k)! }));
  }, [shown, done]);
  const heading = (k: string) => k === "none" ? "No due date"
    : `${!done && k < today ? "Overdue · " : ""}${k === today ? "Today · " : k === plusDays(1) ? "Tomorrow · " : ""}${fmtDue(k)}`;

  const toggle = async (t: CompanyTask) => {
    const next = t.status === "done" ? "open" : "done";
    setTasks((ts) => ts.map((x) => (x.id === t.id ? { ...x, status: next } : x)));
    try { await setTaskDone(t.id, next === "done"); } catch (e: any) { setProblem(e?.message ?? String(e)); load(); }
  };

  if (sample) {
    return (
      <View>
        <Text style={s.title}>Tasks</Text>
        <Text style={[s.badge, s.notice]}>Sign in to see and add tasks. The sample preview shows a few on Home.</Text>
      </View>
    );
  }

  const overdueCount = scoped.filter((t) => !done && bucket(t, today, weekEnd) === "overdue").length;
  const chip = (on: boolean, text: string, onPress: () => void, key?: string) => (
    <Pressable key={key ?? text} onPress={onPress} style={[s.chip, on && s.chipOn]}><Text style={[s.chipText, on && s.chipTextOn]}>{text}</Text></Pressable>
  );

  const row = (t: CompanyTask) => {
    const isDone = t.status === "done";
    const late = !isDone && !!t.dueDate && t.dueDate < today;
    const mine = me && t.assigneeId === me.id;
    const canTick = canEdit && (!me || isAdmin || t.assigneeId === me.id || t.createdBy === me.id);
    const box = (
      <Pressable disabled={!canTick} onPress={() => toggle(t)} accessibilityLabel={isDone ? "Mark not done" : "Mark done"} style={[s.checkbox, isDone && s.checkboxOn]}>
        {isDone && <Text style={s.checkmark}>✓</Text>}
      </Pressable>
    );
    const project = t.projectId && (
      <Pressable onPress={() => onOpenProject(t.projectId!)}>
        <Text style={[s.tdMuted, { textDecorationLine: "underline" }]} numberOfLines={1}>{t.client ? `${t.client} · ` : ""}{t.projectName ?? "Project"}</Text>
      </Pressable>
    );
    if (wide) {
      return (
        <View key={t.id} style={s.tr}>
          <View style={{ width: 28 }}>{box}</View>
          <View style={{ flex: 3 }}>
            <Text style={[s.td, isDone && { textDecorationLine: "line-through", opacity: 0.6 }]}>{t.title}</Text>
            {t.notes && <Text style={s.tdMuted} numberOfLines={2}>{t.notes}</Text>}
          </View>
          <View style={{ flex: 1.8 }}>{project || <Text style={s.tdMuted}>–</Text>}</View>
          <Text style={[s.td, { flex: 1.2 }]} numberOfLines={1}>{mine ? "Me" : t.assignee}</Text>
          <Text style={[s.td, { flex: 1 }, late && { color: theme.warn.fg, fontWeight: "700" }]}>{t.dueDate ? fmtDue(t.dueDate) : "–"}</Text>
          <View style={{ flex: 1.1, alignItems: "flex-start" }}><Text style={s.statusPill} numberOfLines={1}>{sourceLabel(t.source)}</Text></View>
        </View>
      );
    }
    return (
      <View key={t.id} style={[s.card, { flexDirection: "row", gap: 12, alignItems: "flex-start", paddingVertical: 14 }]}>
        {box}
        <View style={{ flex: 1 }}>
          <Text style={[s.body1, isDone && { textDecorationLine: "line-through", opacity: 0.6 }]}>{t.title}</Text>
          {project}
          <Text style={[s.statLabel, { marginTop: 2 }]}>
            <Text style={late ? { color: theme.warn.fg, fontWeight: "700" } : undefined}>{late ? "Overdue" : t.dueDate ? fmtDue(t.dueDate) : "No date"}</Text>
            {mine ? "" : ` · ${t.assignee}`}{t.source !== "manual" ? ` · ${sourceLabel(t.source)}` : ""}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <View>
      <View style={[s.titleRow, { flexWrap: "wrap" }]}>
        <Text style={s.title}>Tasks</Text>
        <View style={[s.row, { alignItems: "center" }]}>
          {wide && <TextInput style={s.search} placeholder="Search tasks" placeholderTextColor={theme.textMuted} value={query} onChangeText={setQuery} />}
          {canEdit && !adding && <Pressable onPress={() => setAdding(true)} style={[s.button, { marginTop: 0 }]}><Text style={s.buttonText}>+ Add task</Text></Pressable>}
        </View>
      </View>
      <Text style={[s.muted, { marginBottom: 8 }]}>
        {scoped.length} {done ? "done in the last 60 days" : "open"}{overdueCount ? ` · ${overdueCount} overdue` : ""}
      </Text>
      {!wide && <TextInput style={[s.search, { width: "100%", marginBottom: 10 }]} placeholder="Search tasks" placeholderTextColor={theme.textMuted} value={query} onChangeText={setQuery} />}

      {adding && canEdit && (
        <AddTaskForm s={s} company={company} me={me} people={people} onCancel={() => setAdding(false)}
          onAdded={async () => { setAdding(false); await load(); }} />
      )}

      <View style={[s.rowWrap, { marginBottom: 8, alignItems: "center" }]}>
        {chip(scope === "mine", "Mine", () => setScope("mine"))}
        {chip(scope === "all", isAdmin ? "Everyone" : "Mine + I assigned", () => setScope("all"))}
        <Text style={s.tdMuted}>  </Text>
        {chip(!done, "Open", () => setDone(false))}
        {chip(done, "Done", () => setDone(true))}
        {loading && <ActivityIndicator color={theme.primary} />}
      </View>
      <View style={[s.rowWrap, { marginBottom: 8 }]}>
        {WHEN.filter(([w]) => !done || (w !== "overdue")).map(([w, l]) => chip(when === w, `${l} · ${count(w)}`, () => setWhen(w), w))}
      </View>
      {sources.length > 1 && (
        <View style={[s.rowWrap, { marginBottom: 12 }]}>
          {chip(source === null, "Any source", () => setSource(null))}
          {sources.map((x) => chip(source === x, sourceLabel(x), () => setSource(source === x ? null : x), x))}
        </View>
      )}
      {problem && <Text style={[s.badge, s.warn, { marginTop: 0, marginBottom: 12 }]}>{problem}</Text>}
      {shown.length === 0 && !loading && <Text style={[s.muted, { padding: 8 }]}>{done ? "Nothing done here yet." : "Nothing to do here."}</Text>}

      {groups.map((g) => (
        <View key={g.key}>
          <Text style={[s.h2, { marginTop: 18 }, !done && g.key !== "none" && g.key < today && { color: theme.warn.fg }]}>{heading(g.key)}</Text>
          {wide ? <View style={s.table}>{g.tasks.map(row)}</View> : g.tasks.map(row)}
        </View>
      ))}
    </View>
  );
}

function AddTaskForm({ s, company, me, people, onCancel, onAdded }:
  { s: S; company: CompanySlug; me: Me | null; people: Person[]; onCancel: () => void; onAdded: () => Promise<void> }) {
  const theme = useTheme();
  const [title, setTitle] = useState("");
  const [due, setDue] = useState(todayKey());
  const [who, setWho] = useState<string | undefined>(me?.id);
  const [findWho, setFindWho] = useState("");
  const [projects, setProjects] = useState<ProjectPick[]>([]);
  const [projectId, setProjectId] = useState<string | undefined>();
  const [findProject, setFindProject] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => { loadProjectPicks(company).then(setProjects).catch(() => setProjects([])); }, [company]);

  const whoMatches = findWho ? people.filter((p) => p.name.toLowerCase().includes(findWho.toLowerCase())).slice(0, 8) : [];
  const projMatches = findProject ? projects.filter((p) => `${p.client} ${p.name}`.toLowerCase().includes(findProject.toLowerCase())).slice(0, 8) : [];
  const whoName = who === me?.id ? "me" : people.find((p) => p.id === who)?.name ?? "me";
  const project = projects.find((p) => p.id === projectId);

  const submit = async () => {
    setProblem(null);
    if (!title.trim()) return setProblem("Type what needs doing.");
    if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) return setProblem("Due date should look like 2026-12-15.");
    const assigneeId = who ?? me?.id;
    if (!assigneeId) return setProblem("Pick who it's for.");
    setBusy(true);
    try {
      await addTask({ title, assigneeId, dueDate: due || undefined, projectId, companyId: await companyId(company) });
      await onAdded();
    } catch (e: any) { setProblem(e?.message ?? String(e)); } finally { setBusy(false); }
  };

  return (
    <View style={[s.card, { maxWidth: 640 }]}>
      <Text style={s.cardTitle}>New task</Text>
      <TextInput style={[s.input, { flex: 0, marginTop: 8 }]} placeholder="What needs doing?" placeholderTextColor={theme.textMuted} value={title} onChangeText={setTitle} />
      <Text style={[s.statLabel, { marginTop: 10 }]}>Due</Text>
      <View style={[s.rowWrap, { alignItems: "center", marginTop: 6 }]}>
        <TextInput style={[s.input, { flex: 0, width: 160, padding: 10 }]} placeholder="YYYY-MM-DD" placeholderTextColor={theme.textMuted} value={due} onChangeText={setDue} />
        {([["Today", 0], ["Tomorrow", 1], ["Next week", 7]] as [string, number][]).map(([l, n]) => (
          <Pressable key={l} onPress={() => setDue(plusDays(n))} style={[s.chip, due === plusDays(n) && s.chipOn]}>
            <Text style={[s.chipText, due === plusDays(n) && s.chipTextOn]}>{l}</Text>
          </Pressable>
        ))}
        <Pressable onPress={() => setDue("")} style={[s.chip, !due && s.chipOn]}><Text style={[s.chipText, !due && s.chipTextOn]}>No date</Text></Pressable>
      </View>
      <Text style={[s.statLabel, { marginTop: 10 }]}>For: <Text style={{ fontWeight: "700", color: theme.text }}>{whoName}</Text></Text>
      <TextInput style={[s.input, { flex: 0, marginTop: 6, padding: 10 }]} placeholder="Search a person" placeholderTextColor={theme.textMuted} value={findWho} onChangeText={setFindWho} />
      <View style={s.rowWrap}>
        {whoMatches.map((p) => (
          <Pressable key={p.id} onPress={() => { setWho(p.id); setFindWho(""); }} style={[s.chip, { marginTop: 6 }, who === p.id && s.chipOn]}>
            <Text style={[s.chipText, who === p.id && s.chipTextOn]}>{p.name}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={[s.statLabel, { marginTop: 10 }]}>Project (optional): <Text style={{ fontWeight: "700", color: theme.text }}>{project ? `${project.client} · ${project.name}` : "none"}</Text></Text>
      <TextInput style={[s.input, { flex: 0, marginTop: 6, padding: 10 }]} placeholder="Search client or project" placeholderTextColor={theme.textMuted} value={findProject} onChangeText={setFindProject} />
      <View style={s.rowWrap}>
        {project && <Pressable onPress={() => setProjectId(undefined)} style={[s.chip, { marginTop: 6 }]}><Text style={s.chipText}>✕ No project</Text></Pressable>}
        {projMatches.map((p) => (
          <Pressable key={p.id} onPress={() => { setProjectId(p.id); setFindProject(""); }} style={[s.chip, { marginTop: 6 }, projectId === p.id && s.chipOn]}>
            <Text style={[s.chipText, projectId === p.id && s.chipTextOn]}>{p.client} · {p.name}</Text>
          </Pressable>
        ))}
      </View>
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
      <View style={s.row}>
        <Pressable style={[s.button, busy && { opacity: 0.6 }]} disabled={busy} onPress={submit}><Text style={s.buttonText}>{busy ? "Adding…" : "Add task"}</Text></Pressable>
        <Pressable style={[s.button, s.buttonGhost]} onPress={onCancel}><Text style={s.buttonGhostText}>Cancel</Text></Pressable>
      </View>
    </View>
  );
}
