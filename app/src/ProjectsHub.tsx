// Projects hub: Estimates, Designs, Jobs and Change orders in one place (replaces the plain Projects list).
// Salespeople see their own estimates, notes and client engagement; designers see their designs and notes;
// PMs, office and admins see everything in the company. Visibility comes from the estimates_board / designs_board
// server functions, which apply the same rules as row-level security. No cost is shown on estimates or designs.
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { totals } from "@fsc/core";
import type { S } from "./styles";
import { useTheme } from "./theme";
import type { CompanySlug } from "./sampleData";
import type { Me, ProjectView } from "./data";
import { companyIdFor } from "./moneyData";
import { ChangeOrdersPage } from "./ChangeOrders";
import { addProjectNote, loadDesigns, loadEstimates, type DesignRow, type EstimateRow, type HubNote } from "./hubData";
import { DesignPaymentBox } from "./DesignOffers";

type Tab = "estimates" | "designs" | "jobs" | "cos";
type EstFilter = "open" | "won" | "lost" | "all";
type JobFilter = "active" | "quoting" | "closed" | "all";

const TAB_LABEL: Record<Tab, string> = { estimates: "Estimates", designs: "Designs", jobs: "Jobs", cos: "Change orders" };
const OFFICE_ROLES = ["admin", "owner_overview", "office_support", "receptionist"];
const ACTIVE = ["sold", "job_walk", "scheduled", "in_progress", "punch_list"];
const CLOSED = ["complete", "warranty", "cancelled"];
const STATUS_LABEL: Record<string, string> = {
  quoting: "Quoting", sold: "Sold", job_walk: "Job walk", scheduled: "Scheduled", in_progress: "In progress",
  punch_list: "Punch list", complete: "Complete", warranty: "Warranty", cancelled: "Cancelled",
};
const QUOTE_LABEL: Record<string, string> = {
  draft: "Draft", sent: "Sent", client_signed: "Client signed", countersigned: "Sold", declined: "Declined", superseded: "Replaced",
};

const whole = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const pct = (v: number | null) => (v === null ? "–" : `${(v * 100).toFixed(1)}%`);
const day = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso);
  return isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

/** Which tabs a person sees, and which one opens first. */
export function hubTabs(me: Me | null): { tabs: Tab[]; first: Tab } {
  if (!me) return { tabs: ["estimates", "designs", "jobs", "cos"], first: "jobs" };
  const r = me.roles;
  if (r.some((x) => OFFICE_ROLES.includes(x)) || r.includes("pm")) return { tabs: ["estimates", "designs", "jobs", "cos"], first: "jobs" };
  if (r.includes("salesperson")) return { tabs: ["estimates", "designs", "jobs"], first: "estimates" };
  if (r.includes("designer")) return { tabs: ["designs", "jobs"], first: "designs" };
  return { tabs: ["jobs"], first: "jobs" };
}

// Estimate status: quotes are priced for 30 days and dead after 90 (sent quotes).
const estAge = (e: EstimateRow): "fresh" | "expired" | "dead" =>
  e.status !== "sent" ? "fresh" : e.ageDays >= 90 ? "dead" : e.ageDays >= 30 ? "expired" : "fresh";
const estGroup = (e: EstimateRow): Exclude<EstFilter, "all"> =>
  e.status === "client_signed" || e.status === "countersigned" ? "won"
    : e.status === "declined" || estAge(e) === "dead" ? "lost" : "open";

/** Sample-data mode: one install estimate per project, built from the project itself. */
function sampleEstimates(projects: ProjectView[]): EstimateRow[] {
  return projects.map((p) => {
    const sold = p.rawStatus !== "quoting";
    return {
      quoteId: `${p.id}-q1`, projectId: p.id, kind: "install", status: sold ? "countersigned" : "sent", version: 1,
      amount: totals(p.lines).price, createdAt: new Date().toISOString(), ageDays: 0, client: p.client, projectName: p.name,
      projectStatus: p.rawStatus, salespersonId: p.salespersonId, salesperson: p.salesperson, pm: p.pm, openTasks: 0, notes: [],
    };
  });
}

export function ProjectsHub({ s, company, wide, me, projects, sample, onOpenProject, onNewProject, onRefresh }: {
  s: S; company: CompanySlug; wide: boolean; me: Me | null; projects: ProjectView[]; sample?: boolean;
  onOpenProject: (id: string) => void; onNewProject: () => void; onRefresh?: () => void;
}) {
  const theme = useTheme();
  const { tabs, first } = useMemo(() => hubTabs(me), [me]);
  const [tab, setTab] = useState<Tab>(first);
  const [query, setQuery] = useState("");
  const [estimates, setEstimates] = useState<EstimateRow[] | null>(null);
  const [designs, setDesigns] = useState<DesignRow[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [localNotes, setLocalNotes] = useState<Record<string, HubNote[]>>({}); // sample mode: notes kept on screen only

  useEffect(() => { if (!tabs.includes(tab)) setTab(first); }, [tabs, first]);

  const sampleSource = sample ? projects : null; // live boards don't depend on the projects list
  const load = useCallback(async () => {
    setProblem(null);
    if (sampleSource) { setEstimates(sampleEstimates(sampleSource)); setDesigns([]); return; }
    try {
      const id = await companyIdFor(company);
      const [e, d] = await Promise.all([loadEstimates(id), loadDesigns(id)]);
      setEstimates(e); setDesigns(d);
    } catch (err: any) {
      setProblem(err?.message ?? String(err)); setEstimates((x) => x ?? []); setDesigns((x) => x ?? []);
    }
  }, [company, sampleSource]);
  useEffect(() => { setEstimates(null); setDesigns(null); load(); }, [load]);

  const refresh = () => { onRefresh?.(); load(); };
  const addNote = async (projectId: string, body: string, quoteId?: string) => {
    if (sample) {
      setLocalNotes((m) => ({ ...m, [projectId]: [{ kind: "note", body, at: new Date().toISOString(), author: me?.name ?? "You" }, ...(m[projectId] ?? [])] }));
      return;
    }
    await addProjectNote(projectId, body, quoteId);
    await load();
  };
  const notesFor = (projectId: string, server: HubNote[]) => [...(localNotes[projectId] ?? []), ...server];

  const q = query.trim().toLowerCase();
  const matches = (...parts: (string | undefined)[]) => !q || parts.filter(Boolean).join(" ").toLowerCase().includes(q);

  return (
    <View>
      <View style={[s.titleRow, !wide && { flexWrap: "wrap", gap: 8 }]}>
        <Text style={s.title}>Projects</Text>
        <View style={[s.row, { alignItems: "center", marginVertical: 0 }]}>
          {wide && <TextInput style={s.search} placeholder="Search client, project, person" placeholderTextColor={theme.textMuted} value={query} onChangeText={setQuery} />}
          {(onRefresh || !sample) && (
            <Pressable onPress={refresh} style={[s.button, s.buttonGhost, { marginTop: 0, paddingVertical: wide ? undefined : 10 }]}>
              <Text style={s.buttonGhostText}>Refresh</Text>
            </Pressable>
          )}
          <Pressable onPress={onNewProject} style={[s.button, { marginTop: 0, paddingVertical: wide ? undefined : 10 }]}>
            <Text style={s.buttonText}>{wide ? "+ New project" : "+ New"}</Text>
          </Pressable>
        </View>
      </View>
      {!wide && (
        <TextInput style={[s.search, { width: "100%", marginTop: 10 }]} placeholder="Search" placeholderTextColor={theme.textMuted} value={query} onChangeText={setQuery} />
      )}
      {tabs.length > 1 && (wide
        ? <View style={[s.tabs, { flexDirection: "row", flexWrap: "wrap" }]}>{tabButtons(s, tabs, tab, setTab)}</View>
        : <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs}>{tabButtons(s, tabs, tab, setTab)}</ScrollView>)}
      {problem && <Text style={[s.badge, s.warn, { marginBottom: 12 }]}>Couldn't load everything: {problem}</Text>}

      {tab === "estimates" && (
        <EstimatesTab s={s} wide={wide} estimates={estimates} projects={projects} matches={matches} notesFor={notesFor}
          canNote onAddNote={addNote} onOpenProject={onOpenProject} />
      )}
      {tab === "designs" && (
        <DesignsTab s={s} wide={wide} designs={designs} matches={matches} notesFor={notesFor} onAddNote={addNote}
          canOpen={(id) => projects.some((p) => p.id === id)} onOpenProject={onOpenProject} sample={!!sample} myId={me?.id} onReload={load} />
      )}
      {tab === "jobs" && (
        <JobsTab s={s} wide={wide} me={me} projects={projects} estimates={estimates ?? []} designs={designs ?? []} matches={matches} onOpenProject={onOpenProject} />
      )}
      {tab === "cos" && (
        <ChangeOrdersPage s={s} wide={wide} hideTitle onOpenProject={onOpenProject}
          projects={projects.filter((p) => matches(p.client, p.name, p.city, p.pm, p.salesperson))} />
      )}
    </View>
  );
}

function tabButtons(s: S, tabs: Tab[], tab: Tab, setTab: (t: Tab) => void) {
  return tabs.map((k) => (
    <Pressable key={k} onPress={() => setTab(k)} style={[s.tab, tab === k && s.tabOn]}>
      <Text style={[s.tabText, tab === k && s.tabTextOn]}>{TAB_LABEL[k]}</Text>
    </Pressable>
  ));
}

function Chips<T extends string>({ s, options, value, onChange, count }:
  { s: S; options: [T, string][]; value: T; onChange: (v: T) => void; count: (v: T) => number }) {
  return (
    <View style={[s.rowWrap, { marginBottom: 14 }]}>
      {options.map(([k, label]) => (
        <Pressable key={k} onPress={() => onChange(k)} style={[s.chip, value === k && s.chipOn]}>
          <Text style={[s.chipText, value === k && s.chipTextOn]}>{label} · {count(k)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

// ------------------------------------------------------------------ notes

function NotesBlock({ s, notes, onAdd, placeholder }:
  { s: S; notes: HubNote[]; onAdd?: (body: string) => Promise<void>; placeholder?: string }) {
  const theme = useTheme();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    if (!onAdd || !text.trim()) return;
    setBusy(true); setErr(null);
    try { await onAdd(text.trim()); setText(""); } catch (e: any) { setErr(e?.message ?? String(e)); } finally { setBusy(false); }
  };
  return (
    <View style={{ marginTop: 8 }}>
      {notes.length === 0 && <Text style={s.tdMuted}>No notes yet.</Text>}
      {notes.map((n, i) => (
        <Text key={i} style={[s.body1, { fontSize: 14 }]}>
          <Text style={s.tdMuted}>{day(n.at)}{n.author ? ` · ${n.author}` : ""}{n.kind === "meeting" ? " · ops meeting" : n.kind === "lead" ? " · lead" : ""}  </Text>
          {n.body}
        </Text>
      ))}
      {onAdd && (
        <View style={[s.row, { alignItems: "center" }]}>
          <TextInput style={[s.input, { paddingVertical: 10, fontSize: 14 }]} placeholder={placeholder ?? "Add a note"} placeholderTextColor={theme.textMuted}
            value={text} onChangeText={setText} onSubmitEditing={save} />
          <Pressable onPress={save} disabled={busy || !text.trim()} style={[s.button, { marginTop: 0, paddingVertical: 10, opacity: busy || !text.trim() ? 0.5 : 1 }]}>
            <Text style={s.buttonText}>{busy ? "Saving" : "Add"}</Text>
          </Pressable>
        </View>
      )}
      {err && <Text style={[s.badge, s.warn]}>{err}</Text>}
    </View>
  );
}

const lastNote = (notes: HubNote[]) => (notes[0] ? `${day(notes[0].at)}: ${notes[0].body}` : "");

// ------------------------------------------------------------------ estimates

function EstimatesTab({ s, wide, estimates, projects, matches, notesFor, canNote, onAddNote, onOpenProject }: {
  s: S; wide: boolean; estimates: EstimateRow[] | null; projects: ProjectView[];
  matches: (...p: (string | undefined)[]) => boolean; notesFor: (projectId: string, server: HubNote[]) => HubNote[];
  canNote: boolean; onAddNote: (projectId: string, body: string, quoteId?: string) => Promise<void>; onOpenProject: (id: string) => void;
}) {
  const [filter, setFilter] = useState<EstFilter>("open");
  const [open, setOpen] = useState<string | null>(null);
  if (!estimates) return <ActivityIndicator style={{ marginTop: 24 }} />;

  // Projects still quoting with no estimate yet (e.g. just created) show here so they aren't lost.
  const withQuote = new Set(estimates.map((e) => e.projectId));
  const noEstimate = projects.filter((p) => p.rawStatus === "quoting" && !withQuote.has(p.id) && matches(p.client, p.name, p.city, p.salesperson));
  const all = estimates.filter((e) => matches(e.client, e.projectName, e.salesperson, e.pm, e.leadSource, e.phone));
  const inFilter = (e: EstimateRow, f: EstFilter) => f === "all" || estGroup(e) === f;
  const rows = all.filter((e) => inFilter(e, filter));
  const openValue = all.filter((e) => estGroup(e) === "open").reduce((t, e) => t + e.amount, 0);

  const statusBadges = (e: EstimateRow) => {
    const age = estAge(e);
    return (
      <View style={[s.rowWrap, { gap: 6, alignItems: "center" }]}>
        <Text style={s.statusPill} numberOfLines={1}>{age === "dead" ? "Dead" : QUOTE_LABEL[e.status] ?? e.status}</Text>
        {age === "expired" && <Text style={[s.badge, s.warn, { marginTop: 0 }]}>Expired</Text>}
        {e.kind === "design" && <Text style={[s.badge, s.info, { marginTop: 0 }]}>Design</Text>}
      </View>
    );
  };
  const engagement = (e: EstimateRow) => {
    const bits: string[] = [];
    bits.push(e.lastCalledAt ? `Called ${day(e.lastCalledAt)}` : e.status === "sent" ? "Not called" : "");
    if (e.openTasks) bits.push(`${e.openTasks} open task${e.openTasks > 1 ? "s" : ""}${e.nextTaskDue ? ` · next ${day(e.nextTaskDue)}` : ""}`);
    if (e.signSentAt) bits.push(e.signSignedAt ? `Signed ${day(e.signSignedAt)}` : `Sign link ${day(e.signSentAt)}`);
    if (e.portalOpenedAt) bits.push(`Portal opened ${day(e.portalOpenedAt)}`);
    return bits.filter(Boolean);
  };
  const sentText = (e: EstimateRow) => (e.sentAt ? `${day(e.sentAt)} · ${e.ageDays}d` : `Created ${day(e.createdAt)}`);
  const notes = (e: EstimateRow) => notesFor(e.projectId, e.notes);
  const toggle = (id: string) => setOpen((o) => (o === id ? null : id));
  const notesPanel = (e: EstimateRow) => (
    <NotesBlock s={s} notes={notes(e)} onAdd={canNote ? (b) => onAddNote(e.projectId, b, e.quoteId) : undefined} placeholder="Add a note (call, visit, what the client said)" />
  );

  return (
    <View>
      <Text style={[s.muted, { marginBottom: 10 }]}>
        {all.filter((e) => estGroup(e) === "open").length} open ({whole(openValue)}). Quotes are priced for 30 days and dead after 90.
      </Text>
      <Chips s={s} value={filter} onChange={setFilter} count={(f) => all.filter((e) => inFilter(e, f)).length}
        options={[["open", "Open"], ["won", "Won"], ["lost", "Lost / expired"], ["all", "All"]]} />
      {rows.length === 0 && <Text style={[s.muted, { padding: 16 }]}>No estimates here.</Text>}
      {wide ? (
        rows.length > 0 && (
          <View style={s.table}>
            <View style={[s.tr, s.thRow]}>
              {([["Client · project", 2.2, "left"], ["Status", 1.4, "left"], ["Amount", 0.9, "right"], ["Sales", 1.1, "left"],
                ["Sent", 0.9, "left"], ["Engagement", 1.8, "left"], ["Notes", 1.8, "left"]] as [string, number, "left" | "right"][]).map(([l, flex, align]) => (
                <Text key={l} style={[s.th, { flex, textAlign: align }]}>{l}</Text>
              ))}
            </View>
            {rows.map((e) => (
              <View key={e.quoteId}>
                <Pressable onPress={() => onOpenProject(e.projectId)} style={({ hovered }: any) => [s.tr, hovered && s.trHover]}>
                  <View style={{ flex: 2.2 }}>
                    <Text style={s.tdStrong} numberOfLines={1}>{e.client}</Text>
                    <Text style={s.tdMuted} numberOfLines={1}>{e.projectName}{e.version > 1 ? ` · v${e.version}` : ""}{e.phone ? ` · ${e.phone}` : ""}</Text>
                  </View>
                  <View style={{ flex: 1.4 }}>{statusBadges(e)}</View>
                  <Text style={[s.tdStrong, { flex: 0.9, textAlign: "right" }]}>{whole(e.amount)}</Text>
                  <View style={{ flex: 1.1, paddingLeft: 12 }}>
                    <Text style={s.td} numberOfLines={1}>{e.salesperson ?? "Unassigned"}</Text>
                    {e.leadSource && <Text style={s.tdMuted} numberOfLines={1}>{e.leadSource}</Text>}
                  </View>
                  <Text style={[s.td, { flex: 0.9 }]} numberOfLines={1}>{sentText(e)}</Text>
                  <View style={{ flex: 1.8 }}>
                    {engagement(e).map((b) => <Text key={b} style={s.tdMuted} numberOfLines={1}>{b}</Text>)}
                  </View>
                  <Pressable onPress={() => toggle(e.quoteId)} style={{ flex: 1.8 }}>
                    <Text style={s.tdMuted} numberOfLines={2}>{lastNote(notes(e)) || "No notes"}</Text>
                    <Text style={[s.link, { marginBottom: 0, fontSize: 13 }]}>{open === e.quoteId ? "Hide notes" : canNote ? "Notes / add" : "Notes"}</Text>
                  </Pressable>
                </Pressable>
                {open === e.quoteId && <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>{notesPanel(e)}</View>}
              </View>
            ))}
          </View>
        )
      ) : (
        rows.map((e) => (
          <View key={e.quoteId} style={s.card}>
            <Pressable onPress={() => onOpenProject(e.projectId)}>
              <View style={s.titleRow}>
                <Text style={[s.cardTitle, { flex: 1 }]} numberOfLines={1}>{e.client}</Text>
                <Text style={s.money}>{whole(e.amount)}</Text>
              </View>
              <Text style={s.muted} numberOfLines={1}>{e.projectName}{e.phone ? ` · ${e.phone}` : ""}</Text>
              <View style={{ marginTop: 6 }}>{statusBadges(e)}</View>
              <Text style={s.muted}>{e.salesperson ?? "Unassigned"} · {sentText(e)}{e.leadSource ? ` · ${e.leadSource}` : ""}</Text>
              {engagement(e).length > 0 && <Text style={s.tdMuted}>{engagement(e).join(" · ")}</Text>}
            </Pressable>
            <View style={s.divider} />
            <Pressable onPress={() => toggle(e.quoteId)}>
              <Text style={s.tdMuted} numberOfLines={open === e.quoteId ? undefined : 2}>{lastNote(notes(e)) || "No notes"}</Text>
              <Text style={[s.link, { marginBottom: 0, marginTop: 4 }]}>{open === e.quoteId ? "Hide notes" : canNote ? "Notes / add" : "Notes"}</Text>
            </Pressable>
            {open === e.quoteId && notesPanel(e)}
          </View>
        ))
      )}
      {(filter === "open" || filter === "all") && noEstimate.length > 0 && (
        <View>
          <Text style={s.h2}>No estimate yet</Text>
          {noEstimate.map((p) => (
            <Pressable key={p.id} onPress={() => onOpenProject(p.id)} style={wide ? ({ hovered }: any) => [s.tr, hovered && s.trHover] : s.card}>
              <View style={{ flex: 1 }}>
                <Text style={s.tdStrong} numberOfLines={1}>{p.client}</Text>
                <Text style={s.tdMuted} numberOfLines={1}>{p.name}{p.city ? ` · ${p.city}` : ""} · {p.salesperson}</Text>
              </View>
              <Text style={[s.link, { marginBottom: 0 }]}>Build estimate ›</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

// ------------------------------------------------------------------ designs

function DesignsTab({ s, wide, designs, matches, notesFor, onAddNote, canOpen, onOpenProject, sample, myId, onReload }: {
  s: S; wide: boolean; designs: DesignRow[] | null; matches: (...p: (string | undefined)[]) => boolean;
  notesFor: (projectId: string, server: HubNote[]) => HubNote[]; onAddNote: (projectId: string, body: string) => Promise<void>;
  canOpen: (projectId: string) => boolean; onOpenProject: (id: string) => void; sample: boolean; myId?: string; onReload: () => void;
}) {
  const [filter, setFilter] = useState<"active" | "complete" | "all">("active");
  const [open, setOpen] = useState<string | null>(null);
  if (!designs) return <ActivityIndicator style={{ marginTop: 24 }} />;
  const all = designs.filter((d) => matches(d.client, d.projectName, d.designer, d.salesperson, d.pm));
  const inFilter = (d: DesignRow, f: typeof filter) => f === "all" || (f === "active" ? d.status === "active" : d.status !== "active");
  const rows = all.filter((d) => inFilter(d, filter));

  const stage = (label: string, paid: number, due: number, when?: string) => {
    const done = due > 0 && paid >= due;
    return `${label} ${done ? "paid" : paid > 0 ? `${whole(paid)} of ${whole(due)}` : "not paid"}${when ? ` · ${day(when)}` : ""}`;
  };
  const stages = (d: DesignRow) => [
    stage("Deposit", d.paid.deposit, d.due.deposit),
    stage("Concept", d.paid.concept, d.due.concept, d.conceptMeetingAt),
    stage("Final", d.paid.final, d.due.final, d.finalAt),
    ...(d.paid.additional ? [`Additional ${whole(d.paid.additional)} paid`] : []),
  ];
  const install = (d: DesignRow) =>
    d.installStatus === "countersigned" ? `Install sold${d.installAmount ? ` ${whole(d.installAmount)}` : ""}`
      : d.installStatus ? `Install estimate: ${QUOTE_LABEL[d.installStatus] ?? d.installStatus}` : "No install estimate yet";
  const designQuote = (d: DesignRow) => (d.designQuoteStatus ? `Design quote ${QUOTE_LABEL[d.designQuoteStatus] ?? d.designQuoteStatus} · ${whole(d.designQuoteAmount)}` : "");
  const notes = (d: DesignRow) => notesFor(d.projectId, d.notes);
  const press = (d: DesignRow) => { if (canOpen(d.projectId)) onOpenProject(d.projectId); else setOpen((o) => (o === d.designId ? null : d.designId)); };
  const toggle = (id: string) => setOpen((o) => (o === id ? null : id));
  const canCollect = (d: DesignRow) => !sample && !!myId && d.designerId === myId && d.status === "active";
  const payBox = (d: DesignRow) => (canCollect(d) ? <DesignPaymentBox key={`pay-${d.designId}-${d.paid.deposit}-${d.paid.concept}-${d.paid.final}`} s={s} d={d} onDone={onReload} /> : null);
  const statusPill = (d: DesignRow) => <Text style={s.statusPill} numberOfLines={1}>{d.status === "active" ? "Active" : d.status === "complete" ? "Complete" : "Cancelled"}</Text>;

  return (
    <View>
      <Text style={[s.muted, { marginBottom: 10 }]}>
        Design contracts: 10% deposit, 50% at the concept meeting, 40% at final. The design fee is credited toward the install.
      </Text>
      <Chips s={s} value={filter} onChange={setFilter} count={(f) => all.filter((d) => inFilter(d, f)).length}
        options={[["active", "Active"], ["complete", "Done / cancelled"], ["all", "All"]]} />
      {rows.length === 0 && <Text style={[s.muted, { padding: 16 }]}>{sample ? "No designs in the sample data." : "No designs here."}</Text>}
      {wide ? (
        rows.length > 0 && (
          <View style={s.table}>
            <View style={[s.tr, s.thRow]}>
              {([["Client · project", 2, "left"], ["Designer", 1.1, "left"], ["Price", 0.8, "right"], ["Status", 0.9, "left"],
                ["Stages", 2, "left"], ["Install", 1.4, "left"], ["Notes", 1.6, "left"]] as [string, number, "left" | "right"][]).map(([l, flex, align]) => (
                <Text key={l} style={[s.th, { flex, textAlign: align }]}>{l}</Text>
              ))}
            </View>
            {rows.map((d) => (
              <View key={d.designId}>
                <Pressable onPress={() => press(d)} style={({ hovered }: any) => [s.tr, hovered && s.trHover]}>
                  <View style={{ flex: 2 }}>
                    <Text style={s.tdStrong} numberOfLines={1}>{d.client}</Text>
                    <Text style={s.tdMuted} numberOfLines={1}>{d.projectName}{d.phone ? ` · ${d.phone}` : ""}{d.salesperson ? ` · sold by ${d.salesperson}` : ""}</Text>
                  </View>
                  <Text style={[s.td, { flex: 1.1 }]} numberOfLines={1}>{d.designer ?? "No designer"}</Text>
                  <Text style={[s.tdStrong, { flex: 0.8, textAlign: "right" }]}>{whole(d.price)}</Text>
                  <View style={{ flex: 0.9, paddingLeft: 12, alignItems: "flex-start" }}>{statusPill(d)}</View>
                  <View style={{ flex: 2 }}>{stages(d).map((t) => <Text key={t} style={s.tdMuted} numberOfLines={1}>{t}</Text>)}</View>
                  <View style={{ flex: 1.4 }}>
                    <Text style={s.td} numberOfLines={1}>{install(d)}</Text>
                    {designQuote(d) !== "" && <Text style={s.tdMuted} numberOfLines={1}>{designQuote(d)}</Text>}
                  </View>
                  <Pressable onPress={() => toggle(d.designId)} style={{ flex: 1.6 }}>
                    <Text style={s.tdMuted} numberOfLines={2}>{lastNote(notes(d)) || "No notes"}</Text>
                    <Text style={[s.link, { marginBottom: 0, fontSize: 13 }]}>{open === d.designId ? "Hide" : canCollect(d) ? "Notes · record payment" : "Notes / add"}</Text>
                  </Pressable>
                </Pressable>
                {open === d.designId && (
                  <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
                    {payBox(d)}
                    <NotesBlock s={s} notes={notes(d)} onAdd={(b) => onAddNote(d.projectId, b)} placeholder="Add a design note" />
                  </View>
                )}
              </View>
            ))}
          </View>
        )
      ) : (
        rows.map((d) => (
          <View key={d.designId} style={s.card}>
            <Pressable onPress={() => press(d)}>
              <View style={s.titleRow}>
                <Text style={[s.cardTitle, { flex: 1 }]} numberOfLines={1}>{d.client}</Text>
                <Text style={s.money}>{whole(d.price)}</Text>
              </View>
              <Text style={s.muted} numberOfLines={1}>{d.projectName}{d.phone ? ` · ${d.phone}` : ""}</Text>
              <View style={[s.rowWrap, { gap: 6, marginTop: 6, alignItems: "center" }]}>
                {statusPill(d)}
                <Text style={s.muted}>{d.designer ?? "No designer"}{d.salesperson ? ` · sold by ${d.salesperson}` : ""}</Text>
              </View>
              {stages(d).map((t) => <Text key={t} style={s.tdMuted}>{t}</Text>)}
              <Text style={s.tdMuted}>{install(d)}{designQuote(d) ? ` · ${designQuote(d)}` : ""}</Text>
            </Pressable>
            <View style={s.divider} />
            <Pressable onPress={() => toggle(d.designId)}>
              <Text style={s.tdMuted} numberOfLines={open === d.designId ? undefined : 2}>{lastNote(notes(d)) || "No notes"}</Text>
              <Text style={[s.link, { marginBottom: 0, marginTop: 4 }]}>{open === d.designId ? "Hide" : canCollect(d) ? "Notes · record payment" : "Notes / add"}</Text>
            </Pressable>
            {open === d.designId && payBox(d)}
            {open === d.designId && <NotesBlock s={s} notes={notes(d)} onAdd={(b) => onAddNote(d.projectId, b)} placeholder="Add a design note" />}
          </View>
        ))
      )}
    </View>
  );
}

// ------------------------------------------------------------------ jobs

function JobsTab({ s, wide, me, projects, estimates, designs, matches, onOpenProject }: {
  s: S; wide: boolean; me: Me | null; projects: ProjectView[]; estimates: EstimateRow[]; designs: DesignRow[];
  matches: (...p: (string | undefined)[]) => boolean; onOpenProject: (id: string) => void;
}) {
  const [filter, setFilter] = useState<JobFilter>("active");
  const [open, setOpen] = useState<string | null>(null);
  const showCounts = !me || me.roles.some((r) => OFFICE_ROLES.includes(r) || r === "pm");

  // Designers can't open projects; their jobs come from the designs they drew.
  const known = new Set(projects.map((p) => p.id));
  const designJobs = designs.filter((d) => !known.has(d.projectId) && d.projectStatus !== "quoting"
    && matches(d.client, d.projectName, d.salesperson, d.pm));

  const group = (raw: string): Exclude<JobFilter, "all"> => (ACTIVE.includes(raw) ? "active" : CLOSED.includes(raw) ? "closed" : "quoting");
  const all = projects.filter((p) => matches(p.client, p.name, p.city, p.salesperson, p.pm));
  const inFilter = (raw: string, f: JobFilter) => f === "all" || group(raw) === f;
  const rows = all.filter((p) => inFilter(p.rawStatus, filter));
  const dRows = designJobs.filter((d) => inFilter(d.projectStatus, filter));
  const count = (f: JobFilter) => all.filter((p) => inFilter(p.rawStatus, f)).length + designJobs.filter((d) => inFilter(d.projectStatus, f)).length;

  const money = (p: ProjectView) => {
    const t = totals(p.lines);
    const paid = p.payments.reduce((a, b) => a + b, 0);
    const cos = p.changeOrders.filter((c) => c.signed).reduce((a, c) => a + c.price, 0);
    return { contract: t.price + cos, balance: t.price + cos - paid, costPct: p.subs.length ? t.costPct : null };
  };
  const related = (p: ProjectView) => ({
    quotes: estimates.filter((e) => e.projectId === p.id),
    design: designs.find((d) => d.projectId === p.id),
    cos: p.changeOrders,
  });
  const countsText = (p: ProjectView) => {
    const r = related(p);
    return `${r.quotes.length} quote${r.quotes.length === 1 ? "" : "s"} · ${r.design ? "design" : "no design"} · ${r.cos.length} CO${r.cos.length === 1 ? "" : "s"}`;
  };
  const detail = (p: ProjectView) => {
    const r = related(p);
    return (
      <View style={{ paddingHorizontal: wide ? 16 : 0, paddingBottom: 12, gap: 2 }}>
        {r.quotes.length === 0 && <Text style={s.tdMuted}>No quotes.</Text>}
        {r.quotes.map((e) => (
          <Text key={e.quoteId} style={s.tdMuted}>
            {e.kind === "design" ? "Design quote" : "Install quote"} v{e.version} · {QUOTE_LABEL[e.status] ?? e.status} · {whole(e.amount)}{e.sentAt ? ` · sent ${day(e.sentAt)}` : ""}
          </Text>
        ))}
        {r.design && <Text style={s.tdMuted}>Design · {r.design.designer ?? "no designer"} · {whole(r.design.price)} · {r.design.status}</Text>}
        {r.cos.map((c) => (
          <Text key={c.id} style={s.tdMuted}>{c.title.replace(/^CO\s*\d+\s*[:.-]\s*/i, `CO ${c.number}: `)} · {whole(c.price)} · {c.status.replace("_", " ")}</Text>
        ))}
      </View>
    );
  };

  return (
    <View>
      <Chips s={s} value={filter} onChange={setFilter} count={count}
        options={[["active", "Active"], ["quoting", "Quoting"], ["closed", "Closed"], ["all", "All"]]} />
      {rows.length + dRows.length === 0 && <Text style={[s.muted, { padding: 16 }]}>No jobs here.</Text>}
      {wide ? (
        rows.length + dRows.length > 0 && (
          <View style={s.table}>
            <View style={[s.tr, s.thRow]}>
              {([["Client · project", 2.4, "left"], ["Status", 1.2, "left"], ["Sales", 1.1, "left"], ["PM", 1.1, "left"],
                ["Contract", 1, "right"], ["Balance", 1, "right"], ["Cost", 0.7, "right"], ...(showCounts ? [["Quotes · design · COs", 1.6, "left"]] : [])] as [string, number, "left" | "right"][])
                .map(([l, flex, align]) => <Text key={l} style={[s.th, { flex, textAlign: align, paddingLeft: l.startsWith("Quotes") ? 16 : 0 }]}>{l}</Text>)}
            </View>
            {rows.map((p) => {
              const m = money(p);
              return (
                <View key={p.id}>
                  <Pressable onPress={() => onOpenProject(p.id)} style={({ hovered }: any) => [s.tr, hovered && s.trHover]}>
                    <View style={{ flex: 2.4 }}>
                      <Text style={s.tdStrong} numberOfLines={1}>{p.client}</Text>
                      <Text style={s.tdMuted} numberOfLines={1}>{p.name}{p.city ? ` · ${p.city}` : ""}</Text>
                    </View>
                    <View style={{ flex: 1.2, alignItems: "flex-start" }}><Text style={s.statusPill} numberOfLines={1}>{p.status}</Text></View>
                    <Text style={[s.td, { flex: 1.1 }]} numberOfLines={1}>{p.salesperson}</Text>
                    <Text style={[s.td, { flex: 1.1 }]} numberOfLines={1}>{p.pm}</Text>
                    <Text style={[s.td, { flex: 1, textAlign: "right" }]}>{whole(m.contract)}</Text>
                    <Text style={[s.tdStrong, { flex: 1, textAlign: "right" }]}>{whole(m.balance)}</Text>
                    <Text style={[s.td, { flex: 0.7, textAlign: "right" }]}>{pct(m.costPct)}</Text>
                    {showCounts && (
                      <Pressable onPress={() => setOpen((o) => (o === p.id ? null : p.id))} style={{ flex: 1.6, paddingLeft: 16 }}>
                        <Text style={[s.link, { marginBottom: 0, fontSize: 13 }]} numberOfLines={1}>{countsText(p)} {open === p.id ? "▴" : "▾"}</Text>
                      </Pressable>
                    )}
                  </Pressable>
                  {open === p.id && detail(p)}
                </View>
              );
            })}
            {dRows.map((d) => (
              <View key={d.designId} style={s.tr}>
                <View style={{ flex: 2.4 }}>
                  <Text style={s.tdStrong} numberOfLines={1}>{d.client}</Text>
                  <Text style={s.tdMuted} numberOfLines={1}>{d.projectName} · from your design</Text>
                </View>
                <View style={{ flex: 1.2, alignItems: "flex-start" }}><Text style={s.statusPill} numberOfLines={1}>{STATUS_LABEL[d.projectStatus] ?? d.projectStatus}</Text></View>
                <Text style={[s.td, { flex: 1.1 }]} numberOfLines={1}>{d.salesperson ?? "–"}</Text>
                <Text style={[s.td, { flex: 1.1 }]} numberOfLines={1}>{d.pm ?? "–"}</Text>
                <Text style={[s.td, { flex: 1, textAlign: "right" }]}>{d.installAmount !== undefined ? whole(d.installAmount) : "–"}</Text>
                <Text style={[s.td, { flex: 1, textAlign: "right" }]}>–</Text>
                <Text style={[s.td, { flex: 0.7, textAlign: "right" }]}>–</Text>
                {showCounts && <View style={{ flex: 1.6 }} />}
              </View>
            ))}
          </View>
        )
      ) : (
        <>
          {rows.map((p) => {
            const m = money(p);
            return (
              <View key={p.id} style={s.card}>
                <Pressable onPress={() => onOpenProject(p.id)}>
                  <View style={s.titleRow}>
                    <Text style={[s.cardTitle, { flex: 1 }]} numberOfLines={1}>{p.client}</Text>
                    <Text style={s.statusPill}>{p.status}</Text>
                  </View>
                  <Text style={s.muted}>{p.name}{p.city ? ` · ${p.city}` : ""}</Text>
                  <Text style={s.muted}>Sales {p.salesperson} · PM {p.pm}</Text>
                  <View style={s.divider} />
                  <View style={s.titleRow}>
                    <Text style={s.money}>{whole(m.contract)}</Text>
                    <Text style={s.muted}>balance {whole(m.balance)} · cost {pct(m.costPct)}</Text>
                  </View>
                </Pressable>
                {showCounts && (
                  <Pressable onPress={() => setOpen((o) => (o === p.id ? null : p.id))}>
                    <Text style={[s.link, { marginBottom: 0, marginTop: 8 }]}>{countsText(p)} {open === p.id ? "▴" : "▾"}</Text>
                  </Pressable>
                )}
                {open === p.id && detail(p)}
              </View>
            );
          })}
          {dRows.map((d) => (
            <View key={d.designId} style={s.card}>
              <View style={s.titleRow}>
                <Text style={[s.cardTitle, { flex: 1 }]} numberOfLines={1}>{d.client}</Text>
                <Text style={s.statusPill}>{STATUS_LABEL[d.projectStatus] ?? d.projectStatus}</Text>
              </View>
              <Text style={s.muted}>{d.projectName} · from your design</Text>
              <Text style={s.muted}>Sales {d.salesperson ?? "–"} · PM {d.pm ?? "–"}</Text>
              {d.installAmount !== undefined && <Text style={s.money}>{whole(d.installAmount)}</Text>}
            </View>
          ))}
        </>
      )}
    </View>
  );
}
