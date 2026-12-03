// Leads page: new lead intake with round-robin suggestion, pipeline by status, lead source report.
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import type { S } from "./styles";
import { useTheme } from "./theme";
import { COMPANIES, type CompanySlug } from "./sampleData";
import { loadCompanyStaff, type StaffOption } from "./data";
import {
  convertLead, createLead, LEAD_CHANNELS, LEAD_SOURCES, loadLeads, loadSourceStats, markLeadLost, suggestSalesperson, scheduleConflicts,
  type Lead, type SourceStat,
} from "./leadsData";
import { AdminIntake } from "./RequestPage";

const whole = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const when = (d?: string) => (d ? new Date(d).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "");
const STATUS: [string, string][] = [["new", "New"], ["consult_booked", "Consultation booked"], ["quoted", "Quoted"], ["won", "Won"], ["lost", "Lost"]];

export function LeadsPage({ s, company, canEdit, wide, onOpenProject }: { s: S; company: CompanySlug; canEdit: boolean; wide: boolean; onOpenProject: (id: string) => void }) {
  const theme = useTheme();
  const [leads, setLeads] = useState<Lead[] | null>(null);
  const [stats, setStats] = useState<SourceStat[]>([]);
  const [staff, setStaff] = useState<StaffOption[]>([]);
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState("open");
  const [problem, setProblem] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!canEdit) { setLeads([]); return; }
    try {
      const [l, st, sf] = await Promise.all([loadLeads(company), loadSourceStats(company), loadCompanyStaff(company)]);
      setLeads(l); setStats(st); setStaff(sf.filter((x) => x.role === "salesperson"));
    } catch (e: any) { setProblem(e.message); }
  }, [company, canEdit]);
  useEffect(() => { reload(); }, [reload]);

  if (!canEdit) return <Text style={[s.badge, s.notice]}>Sample preview: sign in to see and add leads.</Text>;
  if (!leads) return <ActivityIndicator color={theme.primary} />;

  const shown = leads.filter((l) => filter === "all" ? true : filter === "open" ? !["won", "lost"].includes(l.status) : l.status === filter);
  const run = async (fn: () => Promise<void>) => { setProblem(null); try { await fn(); await reload(); } catch (e: any) { setProblem(e?.message ?? String(e)); } };

  return (
    <View style={{ maxWidth: 1100 }}>
      <View style={s.titleRow}>
        <Text style={s.title}>Leads</Text>
        {!adding && <Pressable style={[s.button, { marginTop: 0 }]} onPress={() => setAdding(true)}><Text style={s.buttonText}>+ New lead</Text></Pressable>}
      </View>
      <Text style={s.muted}>{COMPANIES[company].name} · new leads are offered to the next salesperson in the rotation.</Text>
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
      {adding && <NewLeadForm s={s} company={company} staff={staff} onCancel={() => setAdding(false)} onSaved={() => { setAdding(false); reload(); }} />}

      <View style={[s.rowWrap, { marginTop: 12 }]}>
        {[["open", "Open"], ...STATUS, ["all", "All"]].map(([k, l]) => (
          <Pressable key={k} onPress={() => setFilter(k!)} style={[s.chip, { marginTop: 6 }, filter === k && s.chipOn]}>
            <Text style={[s.chipText, filter === k && s.chipTextOn]}>{l} ({leads.filter((x) => k === "all" ? true : k === "open" ? !["won", "lost"].includes(x.status) : x.status === k).length})</Text>
          </Pressable>
        ))}
      </View>

      <View style={wide ? { flexDirection: "row", gap: 24, alignItems: "flex-start", marginTop: 8 } : { marginTop: 8 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          {shown.length === 0 && <Text style={[s.muted, { marginTop: 8 }]}>No leads here.</Text>}
          {shown.map((l) => <LeadCard key={l.id} s={s} l={l} company={company} run={run} onOpenProject={onOpenProject} />)}
        </View>
        <View style={wide ? { width: 360 } : undefined}>
          <Text style={s.h2}>Lead sources</Text>
          <View style={s.card}>
            {stats.length === 0 && <Text style={s.muted}>No leads yet.</Text>}
            {stats.map((x) => (
              <View key={x.source} style={[s.titleRow, { paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: theme.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={s.body1}>{x.source}</Text>
                  <Text style={s.statLabel}>{x.leads} leads · {x.won} won{x.leads ? ` (${Math.round((x.won / x.leads) * 100)}%)` : ""}</Text>
                </View>
                <Text style={s.money}>{whole(x.wonValue)}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>
      {canEdit && <AdminIntake s={s} company={company} />}
    </View>
  );
}

function LeadCard({ s, l, company, run, onOpenProject }: { s: S; l: Lead; company: CompanySlug; run: (fn: () => Promise<void>) => Promise<void>; onOpenProject: (id: string) => void }) {
  const theme = useTheme();
  const [losing, setLosing] = useState(false);
  const [reason, setReason] = useState("");
  const st = STATUS.find(([k]) => k === l.status)?.[1] ?? l.status;
  return (
    <View style={s.card}>
      <View style={s.titleRow}>
        <View style={{ flex: 1 }}>
          <Text style={s.cardTitle}>{l.clientName}</Text>
          <Text style={s.muted}>{[l.address, l.phone, l.email].filter(Boolean).join(" · ") || "No contact details"}</Text>
        </View>
        <Text style={[s.badge, { marginTop: 0 }, l.status === "won" ? s.good : l.status === "lost" ? s.warn : l.status === "quoted" ? s.info : s.notice]}>{st}</Text>
      </View>
      {l.services ? <Text style={[s.body1, { marginTop: 4 }]}>{l.services}</Text> : null}
      <Text style={s.statLabel}>{l.source}{l.channel ? ` · ${l.channel}` : ""}{l.budget ? ` · budget ${whole(l.budget)}` : ""} · {l.salesperson ?? "Unassigned"}{l.consultAt ? ` · consult ${when(l.consultAt)}` : ""}</Text>
      {l.lostReason ? <Text style={s.statLabel}>Lost: {l.lostReason}</Text> : null}
      {losing ? (
        <View style={s.row}>
          <TextInput style={s.input} value={reason} onChangeText={setReason} placeholder="Why was it lost? (price, timing, went elsewhere…)" placeholderTextColor={theme.textMuted} />
          <Pressable style={[s.button, { marginTop: 0 }]} onPress={() => run(() => markLeadLost(l.id, reason))}><Text style={s.buttonText}>Mark lost</Text></Pressable>
        </View>
      ) : (
        <View style={[s.row, { marginVertical: 0, flexWrap: "wrap" }]}>
          {l.projectId
            ? <Pressable onPress={() => onOpenProject(l.projectId!)}><Text style={[s.link, { marginTop: 8, marginRight: 16 }]}>Open project</Text></Pressable>
            : l.status !== "lost" && <Pressable onPress={() => run(async () => { const id = await convertLead(company, l); onOpenProject(id); })}><Text style={[s.link, { marginTop: 8, marginRight: 16 }]}>Start project & quote</Text></Pressable>}
          {!["won", "lost"].includes(l.status) && <Pressable onPress={() => setLosing(true)}><Text style={[s.link, { marginTop: 8 }]}>Mark lost</Text></Pressable>}
        </View>
      )}
    </View>
  );
}

function NewLeadForm({ s, company, staff, onCancel, onSaved }: { s: S; company: CompanySlug; staff: StaffOption[]; onCancel: () => void; onSaved: () => void }) {
  const theme = useTheme();
  const [f, setF] = useState({ clientName: "", phone: "", email: "", address: "", services: "", budget: "", date: "", time: "10:00" });
  const [source, setSource] = useState<string | undefined>();
  const [channel, setChannel] = useState("Phone");
  const [sales, setSales] = useState<string | undefined>();
  const [suggested, setSuggested] = useState<string | undefined>();
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => { suggestSalesperson(company).then((id) => { setSuggested(id); setSales(id); }).catch(() => undefined); }, [company]);
  const [clash, setClash] = useState<{ company: string; what: string; at: string }[]>([]);
  useEffect(() => {
    setClash([]);
    if (!sales || !/^\d{4}-\d{2}-\d{2}$/.test(f.date)) return;
    const at = new Date(`${f.date}T${f.time || "10:00"}:00`);
    if (isNaN(at.getTime())) return;
    const t = setTimeout(() => scheduleConflicts(sales, at.toISOString()).then(setClash).catch(() => undefined), 300);
    return () => clearTimeout(t);
  }, [sales, f.date, f.time]);

  const input = (k: keyof typeof f, placeholder: string, flex = 1) => (
    <TextInput style={[s.input, { flex, minWidth: 140 }]} value={f[k]} onChangeText={(v) => setF({ ...f, [k]: v })} placeholder={placeholder} placeholderTextColor={theme.textMuted} />
  );
  const save = async () => {
    setProblem(null);
    if (!f.clientName.trim()) return setProblem("Enter the client's name.");
    if (!source) return setProblem("Choose where the lead came from. It powers the lead source report.");
    if (f.date && !/^\d{4}-\d{2}-\d{2}$/.test(f.date)) return setProblem("Consultation date should look like 2026-12-15.");
    try {
      await createLead(company, {
        clientName: f.clientName, phone: f.phone, email: f.email, address: f.address, services: f.services,
        budget: f.budget ? Math.round(Number(f.budget.replace(/[^0-9.]/g, "")) * 100) : undefined, source, channel,
        salespersonId: sales, consultAt: f.date ? new Date(`${f.date}T${f.time || "10:00"}:00`).toISOString() : undefined,
      });
      onSaved();
    } catch (e: any) { setProblem(e?.message ?? String(e)); }
  };
  return (
    <View style={[s.card, { marginTop: 12, borderColor: theme.primary }]}>
      <Text style={s.cardTitle}>New lead</Text>
      <View style={[s.row, { flexWrap: "wrap" }]}>{input("clientName", "Client name", 2)}{input("phone", "Phone")}{input("email", "Email", 1.5)}</View>
      <View style={[s.row, { flexWrap: "wrap" }]}>{input("address", "Address (street, city)", 2)}{input("budget", "Budget ($)")}</View>
      <TextInput style={[s.input, { flex: 0, minHeight: 60 }]} multiline value={f.services} onChangeText={(v) => setF({ ...f, services: v })}
        placeholder="What do they want, and where? (e.g. new paver patio and sod in the backyard, HOA)" placeholderTextColor={theme.textMuted} />
      <Text style={[s.statLabel, { marginTop: 10 }]}>Lead source</Text>
      <View style={s.rowWrap}>{LEAD_SOURCES.map((x) => (
        <Pressable key={x} onPress={() => setSource(x)} style={[s.chip, { marginTop: 6 }, source === x && s.chipOn]}><Text style={[s.chipText, source === x && s.chipTextOn]}>{x}</Text></Pressable>
      ))}</View>
      <Text style={[s.statLabel, { marginTop: 10 }]}>Came in by</Text>
      <View style={s.rowWrap}>{LEAD_CHANNELS.map((x) => (
        <Pressable key={x} onPress={() => setChannel(x)} style={[s.chip, { marginTop: 6 }, channel === x && s.chipOn]}><Text style={[s.chipText, channel === x && s.chipTextOn]}>{x}</Text></Pressable>
      ))}</View>
      <Text style={[s.statLabel, { marginTop: 10 }]}>Salesperson {suggested ? "(next in rotation is selected)" : ""}</Text>
      <View style={s.rowWrap}>{staff.map((x) => (
        <Pressable key={x.id} onPress={() => setSales(x.id)} style={[s.chip, { marginTop: 6 }, sales === x.id && s.chipOn]}>
          <Text style={[s.chipText, sales === x.id && s.chipTextOn]}>{x.name}{x.id === suggested ? " · next up" : ""}</Text>
        </Pressable>
      ))}</View>
      <Text style={[s.statLabel, { marginTop: 10 }]}>Consultation (optional: book it while they're on the phone)</Text>
      <View style={s.row}>{input("date", "Date YYYY-MM-DD")}{input("time", "Time HH:MM")}</View>
      {clash.length > 0 && <Text style={[s.badge, s.warn]}>
        Heads up: {staff.find((x) => x.id === sales)?.name ?? "this person"} already has {clash.map((c) => `${c.what.toLowerCase()} for ${c.company} at ${new Date(c.at).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" })}`).join("; ")}. You can still save.
      </Text>}
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
      <View style={s.row}>
        <Pressable style={s.button} onPress={save}><Text style={s.buttonText}>Save lead</Text></Pressable>
        <Pressable style={[s.button, s.buttonGhost]} onPress={onCancel}><Text style={s.buttonGhostText}>Cancel</Text></Pressable>
      </View>
    </View>
  );
}
