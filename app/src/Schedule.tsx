// Team calendar: sub work, job walks, project starts, inspections and consultations across every project the person can see
// (one company at a time). Week grid on desktop, agenda list on phones. Double-booking shows as a warning badge.
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import type { S } from "./styles";
import { useTheme } from "./theme";
import type { CompanySlug } from "./sampleData";
import { dayKey, findConflicts, loadCalendar, todayKey, type CalItem, type CalKind } from "./listData";

type Filter = "all" | "installs" | "walks" | "inspections" | "consults";
const FILTERS: [Filter, string][] = [["all", "All"], ["installs", "Installs"], ["walks", "Job walks"], ["inspections", "Inspections"], ["consults", "Consultations"]];
const inFilter = (f: Filter, k: CalKind) =>
  f === "all" || (f === "installs" && (k === "install" || k === "start")) || (f === "walks" && k === "job_walk")
  || (f === "inspections" && k === "inspection") || (f === "consults" && k === "consult");
const KIND_LABEL: Record<CalKind, string> = { install: "Install", start: "Start", job_walk: "Job walk", inspection: "Inspection", consult: "Consult" };
const KIND_TONE: Record<CalKind, "info" | "good" | "notice" | "pill"> = { install: "info", start: "good", job_walk: "good", inspection: "notice", consult: "pill" };

const monday = (d: Date) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const fmtDay = (d: Date, opts: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-US", opts);
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

export function SchedulePage({ s, company, wide, onOpenProject, sample }:
  { s: S; company: CompanySlug; wide: boolean; onOpenProject: (projectId: string) => void; sample?: boolean }) {
  const theme = useTheme();
  const [weekStart, setWeekStart] = useState(() => monday(new Date()));
  const [filter, setFilter] = useState<Filter>("all");
  const [items, setItems] = useState<CalItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const from = dayKey(days[0]!), to = dayKey(days[6]!);

  const load = useCallback(async () => {
    if (sample) return;
    setLoading(true); setProblem(null);
    try { setItems(await loadCalendar(from, to)); } catch (e: any) { setProblem(e?.message ?? String(e)); } finally { setLoading(false); }
  }, [from, to, sample]);
  useEffect(() => { load(); }, [load]);

  // Conflicts are checked across every company the person can see (Mark sells for both); only this company is shown.
  const conflicts = useMemo(() => findConflicts(items), [items]);
  const mine = items.filter((i) => i.company === company);
  const shown = mine.filter((i) => inFilter(filter, i.kind));
  const onDay = (d: string) => shown.filter((i) => i.startDay <= d && i.endDay >= d)
    .sort((a, b) => (a.at ?? "").localeCompare(b.at ?? "") || a.kind.localeCompare(b.kind) || a.client.localeCompare(b.client));
  const conflictCount = mine.filter((i) => conflicts.has(i.id)).length;
  const today = todayKey();
  const sameMonth = days[0]!.getMonth() === days[6]!.getMonth();
  const weekLabel = `${fmtDay(days[0]!, { month: "short", day: "numeric" })} – ${fmtDay(days[6]!, sameMonth ? { day: "numeric" } : { month: "short", day: "numeric" })}, ${days[6]!.getFullYear()}`;

  if (sample) {
    return (
      <View>
        <Text style={s.title}>Schedule</Text>
        <Text style={[s.badge, s.notice]}>Sign in to see the team calendar: sub work, job walks, inspections and consultations.</Text>
      </View>
    );
  }

  const tone = (k: CalKind) => (KIND_TONE[k] === "pill" ? s.statusPill : [s.badge, s[KIND_TONE[k] as "info" | "good" | "notice"], { marginTop: 0 }]);

  const itemCard = (it: CalItem, day?: string, compact?: boolean) => {
    const warn = conflicts.get(it.id);
    const span = it.startDay !== it.endDay && day ? ` · day ${Math.round((new Date(`${day}T12:00:00`).getTime() - new Date(`${it.startDay}T12:00:00`).getTime()) / 86400000) + 1}` : "";
    const who = it.kind === "install" ? it.sub : it.people.map((p) => p.name.split(" ")[0]).join(", ");
    return (
      <Pressable key={it.id} disabled={!it.projectId} onPress={() => it.projectId && onOpenProject(it.projectId)}
        style={({ hovered }: any) => [s.card, { padding: compact ? 10 : 14, marginBottom: compact ? 8 : 10 }, hovered && s.trHover, it.done && { opacity: 0.6 }]}>
        <View style={[s.rowWrap, { gap: 6, alignItems: "center" }]}>
          <Text style={tone(it.kind)}>{KIND_LABEL[it.kind]}</Text>
          {it.at && <Text style={[s.statLabel, { fontWeight: "700", color: theme.text }]}>{fmtTime(it.at)}</Text>}
          {it.done && <Text style={s.statLabel}>✓ done</Text>}
        </View>
        <Text style={[compact ? s.tdStrong : s.cardTitle, { marginTop: 6 }]} numberOfLines={compact ? 2 : 1}>{it.client || "No client"}</Text>
        <Text style={s.tdMuted} numberOfLines={compact ? 2 : 1}>{it.title}{span}{it.projectName && it.kind !== "consult" ? ` · ${it.projectName}` : ""}</Text>
        {!!who && <Text style={s.tdMuted} numberOfLines={1}>{who}</Text>}
        {!compact && it.detail && <Text style={s.tdMuted} numberOfLines={1}>{it.detail}</Text>}
        {warn && <Text style={[s.badge, s.warn, compact && { fontSize: 11 }]}>Double-booked: {warn.join("; ")}</Text>}
        {!it.projectId && <Text style={[s.tdMuted, { fontSize: 11 }]}>No project yet (open it from Leads)</Text>}
      </Pressable>
    );
  };

  return (
    <View>
      <View style={[s.titleRow, { flexWrap: "wrap" }]}>
        <View>
          <Text style={s.title}>Schedule</Text>
          <Text style={s.eyebrow}>{weekLabel}</Text>
        </View>
        <View style={[s.row, { alignItems: "center" }]}>
          <Pressable onPress={() => setWeekStart(addDays(weekStart, -7))} style={[s.button, s.buttonGhost, { marginTop: 0, paddingHorizontal: 16 }]} accessibilityLabel="Previous week">
            <Text style={s.buttonGhostText}>‹</Text>
          </Pressable>
          <Pressable onPress={() => setWeekStart(monday(new Date()))} style={[s.button, s.buttonGhost, { marginTop: 0 }]}>
            <Text style={s.buttonGhostText}>Today</Text>
          </Pressable>
          <Pressable onPress={() => setWeekStart(addDays(weekStart, 7))} style={[s.button, s.buttonGhost, { marginTop: 0, paddingHorizontal: 16 }]} accessibilityLabel="Next week">
            <Text style={s.buttonGhostText}>›</Text>
          </Pressable>
        </View>
      </View>

      <View style={[s.rowWrap, { marginVertical: 14, alignItems: "center" }]}>
        {FILTERS.map(([f, label]) => (
          <Pressable key={f} onPress={() => setFilter(f)} style={[s.chip, filter === f && s.chipOn]}>
            <Text style={[s.chipText, filter === f && s.chipTextOn]}>{label} · {mine.filter((i) => inFilter(f, i.kind)).length}</Text>
          </Pressable>
        ))}
        {loading && <ActivityIndicator color={theme.primary} />}
      </View>
      {conflictCount > 0 && <Text style={[s.badge, s.warn, { marginTop: 0, marginBottom: 12 }]}>{conflictCount} item{conflictCount === 1 ? "" : "s"} double-booked this week</Text>}
      {problem && <Text style={[s.badge, s.warn, { marginTop: 0, marginBottom: 12 }]}>{problem}</Text>}

      {wide ? (
        <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
          {days.map((d) => {
            const key = dayKey(d);
            const list = onDay(key);
            const isToday = key === today;
            return (
              <View key={key} style={{ flex: 1, minWidth: 0 }}>
                <View style={[s.stat, { padding: 10, marginBottom: 8, flex: 0 }, isToday && { backgroundColor: theme.primarySoft, borderColor: theme.primary }]}>
                  <Text style={s.statKicker}>{fmtDay(d, { weekday: "short" })}</Text>
                  <Text style={[s.tdStrong, { fontSize: 18 }]}>{d.getDate()}</Text>
                </View>
                {list.map((it) => itemCard(it, key, true))}
                {list.length === 0 && <Text style={[s.tdMuted, { paddingHorizontal: 4 }]}>–</Text>}
              </View>
            );
          })}
        </View>
      ) : (
        <View>
          {days.every((d) => onDay(dayKey(d)).length === 0) && !loading && <Text style={[s.muted, { padding: 8 }]}>Nothing scheduled this week.</Text>}
          {days.map((d) => {
            const key = dayKey(d);
            const list = onDay(key);
            if (list.length === 0) return null;
            return (
              <View key={key}>
                <Text style={[s.h2, { marginTop: 14 }]}>{key === today ? "Today · " : ""}{fmtDay(d, { weekday: "long", month: "short", day: "numeric" })}</Text>
                {list.map((it) => itemCard(it, key))}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}
