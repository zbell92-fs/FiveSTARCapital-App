// Home dashboard: what each signed-in person needs to see and do today.
import { useMemo, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { totals } from "@fsc/core";
import type { S } from "./styles";
import { useTheme } from "./theme";
import type { Me, Person, ProjectView, TaskView } from "./data";
import { supabase } from "./supabase";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./config";

const whole = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const today = () => new Date().toISOString().slice(0, 10);
const fmtDate = (d?: string) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "No date");

interface Props {
  s: S;
  wide: boolean;
  me: Me | null;
  projects: ProjectView[]; // already filtered to the current company
  tasks: TaskView[];
  people: Person[];
  canEdit: boolean;
  onOpenProject: (id: string) => void;
  onAddTask: (t: { title: string; assigneeId: string; dueDate?: string; projectId?: string }) => Promise<void>;
  onToggleTask: (id: string, done: boolean) => Promise<void>;
  onReviewCO: (id: string) => Promise<void>;
}

export function Home({ s, wide, me, projects, tasks, people, canEdit, onOpenProject, onAddTask, onToggleTask, onReviewCO }: Props) {
  const roles = me?.roles ?? ["admin"];
  const isAdmin = roles.includes("admin");
  const isOwner = roles.includes("owner_overview");
  const isOffice = isAdmin || roles.includes("office_support") || roles.includes("receptionist");
  const myId = me?.id;

  // ----- what is mine
  const myJobs = useMemo(() => projects.filter((p) =>
    isAdmin || isOwner || isOffice ? !["complete", "cancelled"].includes(p.rawStatus) : p.pmId === myId || p.salespersonId === myId),
  [projects, isAdmin, isOwner, isOffice, myId]);
  const myTasks = myId ? tasks.filter((t) => t.assigneeId === myId) : tasks; // sample preview shows all
  const openTasks = myTasks.filter((t) => t.status === "open");
  const overdue = openTasks.filter((t) => t.dueDate && t.dueDate < today());

  // ----- waiting on me
  const waiting: { key: string; text: string; project: ProjectView; action?: { label: string; run: () => Promise<void> } }[] = [];
  for (const p of projects) {
    const mineAsPm = p.pmId === myId;
    for (const co of p.changeOrders) {
      if (isAdmin && co.flagged && !co.reviewed && co.status !== "draft")
        waiting.push({ key: `flag-${co.id}`, text: `Review flagged ${co.title}`, project: p, action: { label: "Mark reviewed", run: () => onReviewCO(co.id) } });
      if ((mineAsPm || isAdmin) && co.status === "draft")
        waiting.push({ key: `draft-${co.id}`, text: `${co.title} is still a draft`, project: p });
    }
    if (mineAsPm || isAdmin) for (const sub of p.subs.filter((x) => !x.signed))
      waiting.push({ key: `sub-${p.id}-${sub.id}`, text: `${sub.name} hasn't signed their contract (payments on hold)`, project: p });
  }

  // ----- numbers
  const sumJobs = (fn: (p: ProjectView) => number) => myJobs.reduce((a, p) => a + fn(p), 0);
  const revised = (p: ProjectView) => totals(p.lines).price + p.changeOrders.filter((c) => c.signed).reduce((a, c) => a + c.price, 0);
  const balance = sumJobs((p) => revised(p) - p.payments.reduce((a, b) => a + b, 0));

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = me?.name ? `, ${me.name.split(" ")[0]}` : "";

  return (
    <View>
      <Text style={s.eyebrow}>{new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</Text>
      <Text style={s.title}>{greeting}{firstName}</Text>

      <View style={[s.statRow, { flexWrap: "wrap" }]}>
        <View style={[s.hero, { flex: 1.3, minWidth: 220, marginBottom: 0 }]}>
          <Text style={s.heroLabel}>{isAdmin || isOwner || isOffice ? "Balance due on active jobs" : "Balance due on my jobs"}</Text>
          <Text style={s.heroValue} numberOfLines={1} adjustsFontSizeToFit>{whole(balance)}</Text>
          <Text style={s.heroSub}>{myJobs.length} active job{myJobs.length === 1 ? "" : "s"}</Text>
        </View>
        <Tile s={s} label="Open tasks" value={String(openTasks.length)} sub={overdue.length ? `${overdue.length} overdue` : "none overdue"} warn={overdue.length > 0} />
        <Tile s={s} label="Waiting on me" value={String(waiting.length)} sub={waiting.length ? "see below" : "all clear"} warn={waiting.length > 0} />
      </View>

      <View style={wide ? { flexDirection: "row", gap: 24, alignItems: "flex-start" } : undefined}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={s.h2}>Waiting on me</Text>
          {waiting.length === 0 && <Text style={s.muted}>Nothing needs you right now.</Text>}
          {waiting.map((w) => (
            <View key={w.key} style={s.card}>
              <Text style={s.body1}>{w.text}</Text>
              <Text style={s.muted}>{w.project.client} · {w.project.name}</Text>
              <View style={[s.row, { marginVertical: 0 }]}>
                <Pressable onPress={() => onOpenProject(w.project.id)}><Text style={[s.link, { marginTop: 8, marginBottom: 0 }]}>Open project</Text></Pressable>
                {w.action && canEdit && (
                  <Pressable onPress={w.action.run}><Text style={[s.link, { marginTop: 8, marginBottom: 0, marginLeft: 16 }]}>{w.action.label}</Text></Pressable>
                )}
              </View>
            </View>
          ))}

          <Text style={s.h2}>{isAdmin || isOwner || isOffice ? "Active jobs" : "My jobs"}</Text>
          {myJobs.length === 0 && <Text style={s.muted}>No active jobs.</Text>}
          {myJobs.slice(0, 8).map((p) => (
            <Pressable key={p.id} onPress={() => onOpenProject(p.id)} style={[s.card, s.titleRow]}>
              <View style={{ flex: 1 }}>
                <Text style={s.cardTitle}>{p.client}</Text>
                <Text style={s.muted}>{p.name} · {p.status} · PM {p.pm}</Text>
              </View>
              <Text style={s.money}>{whole(revised(p))}</Text>
            </Pressable>
          ))}
        </View>

        <View style={wide ? { width: 400 } : undefined}>
          <Text style={s.h2}>My tasks</Text>
          {canEdit && <AddTask s={s} people={people} myId={myId} projects={myJobs} onAdd={onAddTask} />}
          {openTasks.length === 0 && <Text style={s.muted}>No open tasks.</Text>}
          {openTasks.map((t) => <TaskRow key={t.id} s={s} t={t} canEdit={canEdit} onToggle={onToggleTask} onOpenProject={onOpenProject} />)}
          {myTasks.some((t) => t.status === "done") && (
            <Text style={[s.statLabel, { marginTop: 12 }]}>Done recently</Text>
          )}
          {myTasks.filter((t) => t.status === "done").slice(0, 5).map((t) => (
            <TaskRow key={t.id} s={s} t={t} canEdit={canEdit} onToggle={onToggleTask} onOpenProject={onOpenProject} />
          ))}
          {isAdmin && myId && (
            <>
              <Text style={s.h2}>Tasks I assigned</Text>
              {tasks.filter((t) => t.createdBy === myId && t.assigneeId !== myId && t.status === "open").slice(0, 8).map((t) => (
                <View key={t.id} style={s.card}>
                  <Text style={s.body1}>{t.title}</Text>
                  <Text style={s.muted}>{t.assignee} · due {fmtDate(t.dueDate)}</Text>
                </View>
              ))}
            </>
          )}
        </View>
      </View>
      {!canEdit && <Text style={[s.badge, s.notice]}>Sample preview: tasks can't be added or ticked off until you sign in.</Text>}
      {canEdit && <CalendarFeed s={s} />}
    </View>
  );
}

/** Private calendar link to subscribe to in Zoho Calendar (or iPhone / Google): consultations, job walks, job schedules. */
function CalendarFeed({ s }: { s: S }) {
  const [url, setUrl] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const get = async (fresh = false) => {
    const { data, error } = await supabase.rpc("my_calendar_token", { p_new: fresh });
    if (error) return setProblem(error.message);
    setUrl(`${SUPABASE_URL}/rest/v1/rpc/calendar_feed?p_token=${data}&apikey=${SUPABASE_PUBLISHABLE_KEY}`);
  };
  const copy = async () => { try { await (globalThis as any).navigator?.clipboard?.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ } };
  return (
    <View style={[s.card, { marginTop: 16 }]}>
      <Pressable onPress={() => { setOpen(!open); if (!url) get(); }}>
        <Text style={s.cardTitle}>{open ? "▾" : "▸"} My calendar in Zoho</Text>
      </Pressable>
      {open && (
        <View>
          <Text style={s.muted}>Your consultations, job walks and the schedule of jobs you manage, for both companies. It updates about every hour.</Text>
          <Text style={[s.statLabel, { marginTop: 8 }]}>Zoho Calendar: Settings → Calendars → Subscribe → URL, then paste this. iPhone: Settings → Calendar → Accounts → Add Subscribed Calendar.</Text>
          {url && <Text selectable style={[s.prop, { fontSize: 11, marginTop: 6 }]}>{url}</Text>}
          <View style={s.row}>
            <Pressable onPress={copy}><Text style={s.link}>{copied ? "Copied ✓" : "Copy link"}</Text></Pressable>
            <Pressable onPress={() => get(true)}><Text style={[s.link, { marginLeft: 16 }]}>Make a new link (old one stops working)</Text></Pressable>
          </View>
          <Text style={s.statLabel}>Keep this link private: anyone with it can see your calendar.</Text>
          {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
        </View>
      )}
    </View>
  );
}

function Tile({ s, label, value, sub, warn }: { s: S; label: string; value: string; sub: string; warn?: boolean }) {
  return (
    <View style={[s.stat, { minWidth: 150 }]}>
      <Text style={s.statLabel}>{label}</Text>
      <Text style={s.statValue}>{value}</Text>
      <Text style={[s.statLabel, warn && { color: s.warn.color as string, fontWeight: "700" }]}>{sub}</Text>
    </View>
  );
}

function TaskRow({ s, t, canEdit, onToggle, onOpenProject }:
  { s: S; t: TaskView; canEdit: boolean; onToggle: (id: string, done: boolean) => Promise<void>; onOpenProject: (id: string) => void }) {
  const done = t.status === "done";
  const late = !done && t.dueDate && t.dueDate < today();
  return (
    <View style={[s.card, { flexDirection: "row", gap: 12, alignItems: "flex-start", paddingVertical: 14 }]}>
      <Pressable disabled={!canEdit} onPress={() => onToggle(t.id, !done)} accessibilityLabel={done ? "Mark not done" : "Mark done"}
        style={[s.checkbox, done && s.checkboxOn]}>
        {done && <Text style={s.checkmark}>✓</Text>}
      </Pressable>
      <View style={{ flex: 1 }}>
        <Text style={[s.body1, done && { textDecorationLine: "line-through", opacity: 0.6 }]}>{t.title}</Text>
        <View style={[s.row, { marginVertical: 0, flexWrap: "wrap" }]}>
          <Text style={[s.statLabel, late && { color: s.warn.color as string, fontWeight: "700" }]}>{late ? "Overdue · " : ""}{fmtDate(t.dueDate)}</Text>
          {t.source !== "manual" && <Text style={s.statLabel}>· automatic</Text>}
          {t.projectId && <Pressable onPress={() => onOpenProject(t.projectId!)}><Text style={[s.statLabel, { textDecorationLine: "underline" }]}>· project</Text></Pressable>}
        </View>
      </View>
    </View>
  );
}

function AddTask({ s, people, myId, projects, onAdd }:
  { s: S; people: Person[]; myId?: string; projects: ProjectView[];
    onAdd: (t: { title: string; assigneeId: string; dueDate?: string; projectId?: string }) => Promise<void> }) {
  const theme = useTheme();
  const [title, setTitle] = useState("");
  const [due, setDue] = useState(today());
  const [who, setWho] = useState<string | undefined>(myId);
  const [find, setFind] = useState("");
  const [projectId, setProjectId] = useState<string | undefined>();
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const matches = find ? people.filter((p) => p.name.toLowerCase().includes(find.toLowerCase())).slice(0, 6) : [];
  const whoName = people.find((p) => p.id === who)?.name ?? "me";

  const submit = async () => {
    setProblem(null);
    if (!title.trim()) return setProblem("Type what needs doing.");
    if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) return setProblem("Due date should look like 2026-12-15.");
    try {
      await onAdd({ title, assigneeId: who ?? myId!, dueDate: due || undefined, projectId });
      setTitle(""); setFind(""); setProjectId(undefined); setOpen(false);
    } catch (e: any) { setProblem(e?.message ?? String(e)); }
  };

  if (!open) {
    return <Pressable onPress={() => setOpen(true)} style={[s.button, s.buttonGhost, { marginTop: 0, marginBottom: 10 }]}><Text style={s.buttonGhostText}>+ Add task</Text></Pressable>;
  }
  return (
    <View style={s.card}>
      <TextInput style={[s.input, { flex: 0 }]} placeholder="What needs doing?" placeholderTextColor={theme.textMuted} value={title} onChangeText={setTitle} />
      <TextInput style={[s.input, { flex: 0, marginTop: 8 }]} placeholder="Due date (YYYY-MM-DD)" placeholderTextColor={theme.textMuted} value={due} onChangeText={setDue} />
      <Text style={[s.statLabel, { marginTop: 10 }]}>Assign to: <Text style={{ fontWeight: "700" }}>{who === myId ? "me" : whoName}</Text></Text>
      <TextInput style={[s.input, { flex: 0, marginTop: 6 }]} placeholder="Search a person to assign" placeholderTextColor={theme.textMuted} value={find} onChangeText={setFind} />
      <View style={s.rowWrap}>
        {matches.map((p) => (
          <Pressable key={p.id} onPress={() => { setWho(p.id); setFind(""); }} style={[s.chip, { marginTop: 6 }, who === p.id && s.chipOn]}>
            <Text style={[s.chipText, who === p.id && s.chipTextOn]}>{p.name}</Text>
          </Pressable>
        ))}
      </View>
      {projects.length > 0 && (
        <>
          <Text style={[s.statLabel, { marginTop: 10 }]}>Project (optional)</Text>
          <View style={s.rowWrap}>
            {projects.slice(0, 6).map((p) => (
              <Pressable key={p.id} onPress={() => setProjectId(projectId === p.id ? undefined : p.id)} style={[s.chip, { marginTop: 6 }, projectId === p.id && s.chipOn]}>
                <Text style={[s.chipText, projectId === p.id && s.chipTextOn]}>{p.client}</Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
      <View style={s.row}>
        <Pressable style={s.button} onPress={submit}><Text style={s.buttonText}>Add task</Text></Pressable>
        <Pressable style={[s.button, s.buttonGhost]} onPress={() => setOpen(false)}><Text style={s.buttonGhostText}>Cancel</Text></Pressable>
      </View>
    </View>
  );
}
