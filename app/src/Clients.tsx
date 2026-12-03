// Clients of the selected company: only the ones this person may see (office: all of the company's clients; salespeople:
// their own). Each client opens to show their leads, quotes and projects (contract amounts are PRICE; cost never appears).
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import type { S } from "./styles";
import { useTheme } from "./theme";
import type { CompanySlug } from "./sampleData";
import { loadCompanyClients, type ClientRow } from "./listData";

const whole = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const fmtDate = (iso?: string) => (iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "");
const label = (x: string) => x.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const PROJECT_STATUS: Record<string, string> = {
  quoting: "Quoting", sold: "Sold", job_walk: "Job walk", scheduled: "Scheduled", in_progress: "In progress",
  punch_list: "Punch list", complete: "Complete", warranty: "Warranty", cancelled: "Cancelled",
};
const QUOTE_STATUS: Record<string, string> = { draft: "Draft", sent: "Sent", client_signed: "Client signed", countersigned: "Sold", declined: "Declined" };
const LEAD_STATUS: Record<string, string> = { new: "New", consult_booked: "Consult booked", quoted: "Quoted", won: "Won", lost: "Lost" };
const ACTIVE = ["sold", "job_walk", "scheduled", "in_progress", "punch_list"];

export function ClientsPage({ s, company, wide, onOpenProject, sample }:
  { s: S; company: CompanySlug; wide: boolean; onOpenProject: (projectId: string) => void; sample?: boolean }) {
  const theme = useTheme();
  const [rows, setRows] = useState<ClientRow[]>([]);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (sample) return;
    setLoading(true); setProblem(null);
    try { setRows(await loadCompanyClients(company)); } catch (e: any) { setProblem(e?.message ?? String(e)); } finally { setLoading(false); }
  }, [company, sample]);
  useEffect(() => { load(); }, [load]);

  if (sample) {
    return (
      <View>
        <Text style={s.title}>Clients</Text>
        <Text style={[s.badge, s.notice]}>Sign in to see your clients with their leads, quotes and projects.</Text>
      </View>
    );
  }

  const q = query.trim().toLowerCase();
  const digits = q.replace(/\D/g, "");
  const shown = rows.filter((c) => !q || `${c.name} ${c.email ?? ""} ${c.city}`.toLowerCase().includes(q)
    || (digits.length >= 3 && (c.phone ?? "").replace(/\D/g, "").includes(digits)));
  const contract = (c: ClientRow) => c.projects.reduce((a, p) => a + (p.status === "cancelled" ? 0 : p.contract), 0);
  const activeJobs = (c: ClientRow) => c.projects.filter((p) => ACTIVE.includes(p.status)).length;
  const openLeads = (c: ClientRow) => c.leads.filter((l) => !["won", "lost"].includes(l.status)).length;
  const summary = (c: ClientRow) => [
    c.projects.length ? `${c.projects.length} project${c.projects.length === 1 ? "" : "s"}` : "",
    activeJobs(c) ? `${activeJobs(c)} active` : "",
    openLeads(c) ? `${openLeads(c)} open lead${openLeads(c) === 1 ? "" : "s"}` : "",
  ].filter(Boolean).join(" · ") || "No jobs yet";

  const detail = (c: ClientRow) => (
    <View style={{ paddingHorizontal: wide ? 16 : 0, paddingBottom: 14, paddingTop: wide ? 4 : 10, gap: 4 }}>
      <Text style={s.statKicker}>Projects</Text>
      {c.projects.length === 0 && <Text style={s.tdMuted}>None</Text>}
      {c.projects.map((p) => (
        <Pressable key={p.id} onPress={() => onOpenProject(p.id)} style={({ hovered }: any) => [s.titleRow, { paddingVertical: 6, borderRadius: 6 }, hovered && s.trHover]}>
          <View style={{ flex: 1 }}>
            <Text style={[s.td, { textDecorationLine: "underline" }]} numberOfLines={1}>{p.name}</Text>
            <Text style={s.tdMuted} numberOfLines={1}>{[p.salesperson && `Sales ${p.salesperson}`, p.pm && `PM ${p.pm}`, fmtDate(p.createdAt)].filter(Boolean).join(" · ")}</Text>
          </View>
          <Text style={s.statusPill}>{PROJECT_STATUS[p.status] ?? label(p.status)}</Text>
          <Text style={[s.tdStrong, { minWidth: 90, textAlign: "right" }]}>{p.contract ? whole(p.contract) : "–"}</Text>
        </Pressable>
      ))}
      <Text style={[s.statKicker, { marginTop: 8 }]}>Quotes</Text>
      {c.quotes.length === 0 && <Text style={s.tdMuted}>None</Text>}
      {c.quotes.map((x) => (
        <Pressable key={x.id} onPress={() => onOpenProject(x.projectId)} style={({ hovered }: any) => [s.titleRow, { paddingVertical: 6, borderRadius: 6 }, hovered && s.trHover]}>
          <View style={{ flex: 1 }}>
            <Text style={s.td} numberOfLines={1}>{x.project} · {x.kind === "design" ? "Design" : "Install"}{x.version > 1 ? ` v${x.version}` : ""}</Text>
            <Text style={s.tdMuted}>{x.sentAt ? `Sent ${fmtDate(x.sentAt)}` : `Started ${fmtDate(x.createdAt)}`}</Text>
          </View>
          <Text style={s.statusPill}>{QUOTE_STATUS[x.status] ?? label(x.status)}</Text>
          <Text style={[s.td, { minWidth: 90, textAlign: "right" }]}>{whole(x.price)}</Text>
        </Pressable>
      ))}
      <Text style={[s.statKicker, { marginTop: 8 }]}>Leads</Text>
      {c.leads.length === 0 && <Text style={s.tdMuted}>None</Text>}
      {c.leads.map((l) => (
        <Pressable key={l.id} disabled={!l.projectId} onPress={() => l.projectId && onOpenProject(l.projectId)}
          style={({ hovered }: any) => [s.titleRow, { paddingVertical: 6, borderRadius: 6 }, hovered && !!l.projectId && s.trHover]}>
          <View style={{ flex: 1 }}>
            <Text style={s.td} numberOfLines={1}>{l.source}{l.services ? ` · ${l.services}` : ""}</Text>
            <Text style={s.tdMuted} numberOfLines={1}>{[l.salesperson, l.consultAt ? `Consult ${fmtDate(l.consultAt)}` : `In ${fmtDate(l.createdAt)}`].filter(Boolean).join(" · ")}</Text>
          </View>
          <Text style={s.statusPill}>{LEAD_STATUS[l.status] ?? label(l.status)}</Text>
        </Pressable>
      ))}
    </View>
  );

  return (
    <View>
      <View style={[s.titleRow, { flexWrap: "wrap" }]}>
        <Text style={s.title}>Clients</Text>
        <View style={[s.row, { alignItems: "center" }]}>
          <TextInput style={[s.search, !wide && { width: "100%", flex: 1 }]} placeholder="Search name, phone, email, city"
            placeholderTextColor={theme.textMuted} value={query} onChangeText={setQuery} />
          {wide && <Pressable onPress={load} style={[s.button, s.buttonGhost, { marginTop: 0 }]}><Text style={s.buttonGhostText}>Refresh</Text></Pressable>}
        </View>
      </View>
      <View style={[s.row, { alignItems: "center", marginBottom: 12 }]}>
        <Text style={s.muted}>{shown.length} client{shown.length === 1 ? "" : "s"}{q ? ` of ${rows.length}` : ""}</Text>
        {loading && <ActivityIndicator color={theme.primary} />}
      </View>
      {problem && <Text style={[s.badge, s.warn, { marginTop: 0, marginBottom: 12 }]}>{problem}</Text>}

      {wide ? (
        <View style={s.table}>
          <View style={[s.tr, s.thRow]}>
            {([["Client", 2.2, "left"], ["Phone", 1.2, "left"], ["Email", 1.8, "left"], ["City", 1, "left"], ["Jobs", 1.6, "left"], ["Contracts", 1, "right"]] as
              [string, number, "left" | "right"][]).map(([l, flex, align]) => <Text key={l} style={[s.th, { flex, textAlign: align }]}>{l}</Text>)}
          </View>
          {shown.length === 0 && !loading && <Text style={[s.muted, { padding: 16 }]}>{q ? "No clients match." : "No clients yet."}</Text>}
          {shown.map((c) => (
            <View key={c.id}>
              <Pressable onPress={() => setOpen(open === c.id ? null : c.id)} style={({ hovered }: any) => [s.tr, hovered && s.trHover, open === c.id && { borderBottomWidth: 0 }]}>
                <Text style={[s.tdStrong, { flex: 2.2 }]} numberOfLines={1}>{open === c.id ? "▾ " : "▸ "}{c.name}</Text>
                <Text style={[s.td, { flex: 1.2 }]} numberOfLines={1}>{c.phone ?? ""}</Text>
                <Text style={[s.td, { flex: 1.8 }]} numberOfLines={1}>{c.email ?? ""}</Text>
                <Text style={[s.td, { flex: 1 }]} numberOfLines={1}>{c.city}</Text>
                <Text style={[s.tdMuted, { flex: 1.6, marginTop: 0 }]} numberOfLines={1}>{summary(c)}</Text>
                <Text style={[s.tdStrong, { flex: 1, textAlign: "right" }]}>{contract(c) ? whole(contract(c)) : "–"}</Text>
              </Pressable>
              {open === c.id && <View style={{ borderBottomWidth: 1, borderBottomColor: theme.border, paddingLeft: 24 }}>{detail(c)}</View>}
            </View>
          ))}
        </View>
      ) : (
        <View>
          {shown.length === 0 && !loading && <Text style={[s.muted, { padding: 8 }]}>{q ? "No clients match." : "No clients yet."}</Text>}
          {shown.map((c) => (
            <Pressable key={c.id} onPress={() => setOpen(open === c.id ? null : c.id)} style={s.card}>
              <View style={s.titleRow}>
                <Text style={[s.cardTitle, { flex: 1 }]} numberOfLines={1}>{c.name}</Text>
                {contract(c) > 0 && <Text style={s.money}>{whole(contract(c))}</Text>}
              </View>
              <Text style={s.muted} numberOfLines={1}>{[c.city, c.phone].filter(Boolean).join(" · ") || "No phone on file"}</Text>
              {c.email && <Text style={s.muted} numberOfLines={1}>{c.email}</Text>}
              <Text style={[s.statLabel, { marginTop: 4 }]}>{open === c.id ? "▾ " : "▸ "}{summary(c)}</Text>
              {open === c.id && <><View style={s.divider} />{detail(c)}</>}
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
