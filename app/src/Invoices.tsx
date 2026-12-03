// Client billing across every job this person can see (one company): milestones ready to bill or invoiced, client-signed change
// orders (paid up front), and payments collected. PRICE only: no cost is read or shown here.
// Every invoice is due as soon as the work is completed (Tim): a milestone is due on its completed_at (else invoiced_at),
// a change order on the client's signature (paid up front). Past due = still unpaid the day after it was due, whether or
// not the invoice has gone out yet (work done but not billed is flagged too).
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import type { S } from "./styles";
import { useTheme } from "./theme";
import type { CompanySlug } from "./sampleData";
import { recordPayment, setMilestoneStatus } from "./moneyData";
import { loadInvoices, type InvoiceData, type InvoiceRow } from "./listData";

type Tab = "unpaid" | "ready" | "collected";
const METHODS: [string, string][] = [["check", "Check"], ["ach", "ACH"], ["card", "Card"], ["financing_wells_fargo", "Wells Fargo"], ["financing_regions", "Regions"], ["other", "Other"]];
const methodLabel = (m: string) => METHODS.find(([k]) => k === m)?.[1] ?? m;
const whole = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const exact = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const fmtDate = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "–");
const dueAt = (r: InvoiceRow) => (r.kind === "change_order" ? r.billedAt : r.readyAt ?? r.billedAt);
const ageDays = (iso?: string) => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86400000) : 0);
const monthStart = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); };
const toCents = (text: string) => { const n = Number(text.replace(/[$,\s]/g, "")); return Number.isFinite(n) ? Math.round(n * 100) : NaN; };

export function InvoicesPage({ s, company, wide, onOpenProject, sample, canEdit = true }:
  { s: S; company: CompanySlug; wide: boolean; onOpenProject: (projectId: string) => void; sample?: boolean; canEdit?: boolean }) {
  const theme = useTheme();
  const [tab, setTab] = useState<Tab>("unpaid");
  const [data, setData] = useState<InvoiceData>({ open: [], payments: [] });
  const [loading, setLoading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [paying, setPaying] = useState<string | null>(null);
  const [allCollected, setAllCollected] = useState(false);

  const load = useCallback(async () => {
    if (sample) return;
    setLoading(true); setProblem(null);
    const since = new Date(); since.setDate(since.getDate() - 90);
    const from = since < monthStart() ? since : monthStart();
    try { setData(await loadInvoices(company, from.toISOString())); } catch (e: any) { setProblem(e?.message ?? String(e)); } finally { setLoading(false); }
  }, [company, sample]);
  useEffect(() => { load(); }, [load]);

  const billed = useMemo(() => data.open.filter((r) => r.status === "invoiced" || r.kind === "change_order")
    .sort((a, b) => (a.billedAt ?? "").localeCompare(b.billedAt ?? "")), [data]);
  const ready = useMemo(() => data.open.filter((r) => r.status === "ready")
    .sort((a, b) => (a.readyAt ?? "").localeCompare(b.readyAt ?? "") || a.client.localeCompare(b.client)), [data]);
  const pastDue = [...billed, ...ready].filter((r) => ageDays(dueAt(r)) >= 1);
  const thisMonth = data.payments.filter((p) => new Date(p.receivedAt) >= monthStart());
  const collected = allCollected ? data.payments : thisMonth;
  const bal = (r: InvoiceRow) => r.amount - r.paid;
  const sum = (rs: InvoiceRow[]) => rs.reduce((a, r) => a + bal(r), 0);

  if (sample) {
    return (
      <View>
        <Text style={s.title}>Invoices</Text>
        <Text style={[s.badge, s.notice]}>Sign in to see what's billed, past due, ready to bill and collected.</Text>
      </View>
    );
  }

  const run = async (fn: () => Promise<void>) => {
    setProblem(null);
    try { await fn(); await load(); } catch (e: any) { setProblem(e?.message ?? String(e)); }
  };

  const TABS: [Tab, string, number][] = [["unpaid", "Unpaid", billed.length], ["ready", "Ready to bill", ready.length], ["collected", "Collected", collected.length]];
  const rows = tab === "unpaid" ? billed : ready;

  const actions = (r: InvoiceRow) => canEdit && (
    <View style={[s.rowWrap, { gap: 6 }]}>
      {r.status === "ready" && (
        <Pressable onPress={() => run(() => setMilestoneStatus(r.id, "invoiced"))} style={[s.chip, s.chipOn]}>
          <Text style={[s.chipText, s.chipTextOn]}>Mark invoiced</Text>
        </Pressable>
      )}
      <Pressable onPress={() => setPaying(paying === r.key ? null : r.key)} style={[s.chip, paying === r.key && s.chipOn]}>
        <Text style={[s.chipText, paying === r.key && s.chipTextOn]}>Record payment</Text>
      </Pressable>
    </View>
  );
  const due = (r: InvoiceRow) => {
    const age = ageDays(dueAt(r));
    return (
      <View style={{ alignItems: "flex-start" }}>
        <Text style={s.tdMuted}>{r.status === "ready" ? `Work done ${fmtDate(r.readyAt)} · not invoiced yet` : `Due ${fmtDate(dueAt(r))}`}</Text>
        {age >= 1 && <Text style={[s.badge, s.warn, { marginTop: 4, fontSize: 12 }]}>{age} day{age === 1 ? "" : "s"} past due</Text>}
      </View>
    );
  };

  return (
    <View>
      <View style={[s.titleRow, { flexWrap: "wrap" }]}>
        <Text style={s.title}>Invoices</Text>
        <View style={[s.row, { alignItems: "center" }]}>
          {loading && <ActivityIndicator color={theme.primary} />}
          <Pressable onPress={load} style={[s.button, s.buttonGhost, { marginTop: 0 }]}><Text style={s.buttonGhostText}>Refresh</Text></Pressable>
        </View>
      </View>

      <View style={[s.statRow, { flexWrap: "wrap" }]}>
        <View style={[s.hero, { flex: 1.3, minWidth: 220, marginBottom: 0 }]}>
          <Text style={s.heroLabel}>Billed, not paid</Text>
          <Text style={s.heroValue} numberOfLines={1} adjustsFontSizeToFit>{whole(sum(billed))}</Text>
          <Text style={s.heroSub}>{billed.length} invoice{billed.length === 1 ? "" : "s"} open</Text>
        </View>
        <Tile s={s} label="Past due" value={whole(sum(pastDue))} sub={`${pastDue.length} unpaid after the work was done`} warn={pastDue.length > 0} />
        <Tile s={s} label="Collected this month" value={whole(thisMonth.reduce((a, p) => a + p.amount, 0))} sub={`${thisMonth.length} payment${thisMonth.length === 1 ? "" : "s"}`} />
        <Tile s={s} label="Ready to bill" value={whole(sum(ready))} sub={`${ready.length} milestone${ready.length === 1 ? "" : "s"}`} />
      </View>

      <View style={[s.rowWrap, s.tabs]}>
        {TABS.map(([t, label, n]) => (
          <Pressable key={t} onPress={() => setTab(t)} style={[s.tab, tab === t && s.tabOn]}>
            <Text style={[s.tabText, tab === t && s.tabTextOn]}>{label} · {n}</Text>
          </Pressable>
        ))}
      </View>
      {problem && <Text style={[s.badge, s.warn, { marginTop: 0, marginBottom: 12 }]}>{problem}</Text>}

      {tab !== "collected" && (
        <>
          {rows.length === 0 && !loading && <Text style={[s.muted, { padding: 8 }]}>{tab === "unpaid" ? "Nothing billed and unpaid." : "No milestones are ready to bill."}</Text>}
          {wide ? rows.length > 0 && (
            <View style={s.table}>
              <View style={[s.tr, s.thRow]}>
                {([["Client · project", 2.2, "left"], ["For", 2, "left"], [tab === "unpaid" ? "Billed" : "Ready", 1.2, "left"], ["Amount", 1, "right"],
                  ["Balance", 1, "right"], ["", 2, "left"]] as [string, number, "left" | "right"][]).map(([l, flex, align], i) => (
                  <Text key={i} style={[s.th, { flex, textAlign: align }]}>{l}</Text>
                ))}
              </View>
              {rows.map((r) => (
                <View key={r.key}>
                  <Pressable onPress={() => onOpenProject(r.projectId)} style={({ hovered }: any) => [s.tr, hovered && s.trHover, paying === r.key && { borderBottomWidth: 0 }]}>
                    <View style={{ flex: 2.2 }}>
                      <Text style={s.tdStrong} numberOfLines={1}>{r.client}</Text>
                      <Text style={s.tdMuted} numberOfLines={1}>{r.project}</Text>
                    </View>
                    <View style={{ flex: 2 }}>
                      <Text style={s.td} numberOfLines={2}>{r.name}</Text>
                      {r.isDeposit && <Text style={s.tdMuted}>Deposit</Text>}
                    </View>
                    <View style={{ flex: 1.2 }}>{due(r)}</View>
                    <Text style={[s.td, { flex: 1, textAlign: "right" }]}>{whole(r.amount)}</Text>
                    <Text style={[s.tdStrong, { flex: 1, textAlign: "right" }]}>{exact(bal(r))}</Text>
                    <View style={{ flex: 2, paddingLeft: 12 }}>{actions(r)}</View>
                  </Pressable>
                  {paying === r.key && <PayForm s={s} row={r} onCancel={() => setPaying(null)}
                    onSave={(amount, method) => run(async () => { await pay(r, amount, method); setPaying(null); })} />}
                </View>
              ))}
            </View>
          ) : rows.map((r) => (
            <View key={r.key} style={s.card}>
              <Pressable onPress={() => onOpenProject(r.projectId)}>
                <View style={s.titleRow}>
                  <Text style={[s.cardTitle, { flex: 1 }]} numberOfLines={1}>{r.client}</Text>
                  <Text style={s.money}>{whole(bal(r))}</Text>
                </View>
                <Text style={s.muted} numberOfLines={2}>{r.project} · {r.name}{r.paid ? ` · ${whole(r.paid)} of ${whole(r.amount)} paid` : ""}</Text>
                <View style={{ marginTop: 4 }}>{due(r)}</View>
              </Pressable>
              <View style={{ marginTop: 10 }}>{actions(r)}</View>
              {paying === r.key && <PayForm s={s} row={r} onCancel={() => setPaying(null)}
                onSave={(amount, method) => run(async () => { await pay(r, amount, method); setPaying(null); })} />}
            </View>
          ))}
        </>
      )}

      {tab === "collected" && (
        <>
          <View style={[s.rowWrap, { marginBottom: 12 }]}>
            <Pressable onPress={() => setAllCollected(false)} style={[s.chip, !allCollected && s.chipOn]}><Text style={[s.chipText, !allCollected && s.chipTextOn]}>This month</Text></Pressable>
            <Pressable onPress={() => setAllCollected(true)} style={[s.chip, allCollected && s.chipOn]}><Text style={[s.chipText, allCollected && s.chipTextOn]}>Last 90 days</Text></Pressable>
            <Text style={[s.muted, { alignSelf: "center" }]}>  {whole(collected.reduce((a, p) => a + p.amount, 0))} total</Text>
          </View>
          {collected.length === 0 && !loading && <Text style={[s.muted, { padding: 8 }]}>No payments yet.</Text>}
          {wide ? collected.length > 0 && (
            <View style={s.table}>
              <View style={[s.tr, s.thRow]}>
                {([["Received", 1.1, "left"], ["Client · project", 2.4, "left"], ["For", 1.6, "left"], ["Method", 1, "left"], ["Amount", 1, "right"]] as
                  [string, number, "left" | "right"][]).map(([l, flex, align]) => <Text key={l} style={[s.th, { flex, textAlign: align }]}>{l}</Text>)}
              </View>
              {collected.map((p) => (
                <Pressable key={p.id} onPress={() => onOpenProject(p.projectId)} style={({ hovered }: any) => [s.tr, hovered && s.trHover]}>
                  <Text style={[s.td, { flex: 1.1 }]}>{fmtDate(p.receivedAt)}</Text>
                  <View style={{ flex: 2.4 }}>
                    <Text style={s.tdStrong} numberOfLines={1}>{p.client}</Text>
                    <Text style={s.tdMuted} numberOfLines={1}>{p.project}</Text>
                  </View>
                  <Text style={[s.td, { flex: 1.6 }]} numberOfLines={1}>{p.what}</Text>
                  <Text style={[s.td, { flex: 1 }]}>{methodLabel(p.method)}</Text>
                  <Text style={[s.tdStrong, { flex: 1, textAlign: "right" }]}>{exact(p.amount)}</Text>
                </Pressable>
              ))}
            </View>
          ) : collected.map((p) => (
            <Pressable key={p.id} onPress={() => onOpenProject(p.projectId)} style={s.card}>
              <View style={s.titleRow}>
                <Text style={[s.cardTitle, { flex: 1 }]} numberOfLines={1}>{p.client}</Text>
                <Text style={s.money}>{exact(p.amount)}</Text>
              </View>
              <Text style={s.muted} numberOfLines={1}>{p.project} · {p.what}</Text>
              <Text style={s.statLabel}>{fmtDate(p.receivedAt)} · {methodLabel(p.method)}</Text>
            </Pressable>
          ))}
        </>
      )}
    </View>
  );
}

const pay = (r: InvoiceRow, amount: number, method: string) =>
  recordPayment(r.projectId, { ...(r.kind === "milestone" ? { milestoneId: r.id } : { changeOrderId: r.id }), amount, method });

function PayForm({ s, row, onSave, onCancel }: { s: S; row: InvoiceRow; onSave: (amount: number, method: string) => Promise<void>; onCancel: () => void }) {
  const theme = useTheme();
  const [amount, setAmount] = useState(((row.amount - row.paid) / 100).toFixed(2));
  const [method, setMethod] = useState("check");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const save = async () => {
    const cents = toCents(amount);
    if (!Number.isFinite(cents) || cents <= 0) return setProblem("Type the amount received, e.g. 2500.00");
    if (cents > row.amount - row.paid) return setProblem(`That's more than the ${exact(row.amount - row.paid)} still owed.`);
    setProblem(null); setBusy(true);
    try { await onSave(cents, method); } finally { setBusy(false); }
  };
  return (
    <View style={{ padding: 16, gap: 8, borderBottomWidth: 1, borderBottomColor: theme.border, backgroundColor: theme.surfaceAlt, borderRadius: 8, marginTop: 8 }}>
      <Text style={s.statLabel}>Payment received for {row.name}</Text>
      <View style={[s.rowWrap, { alignItems: "center" }]}>
        <TextInput style={[s.input, { flex: 0, width: 160, padding: 10 }]} keyboardType="decimal-pad" value={amount} onChangeText={setAmount}
          placeholder="Amount" placeholderTextColor={theme.textMuted} />
        {METHODS.map(([k, l]) => (
          <Pressable key={k} onPress={() => setMethod(k)} style={[s.chip, method === k && s.chipOn]}><Text style={[s.chipText, method === k && s.chipTextOn]}>{l}</Text></Pressable>
        ))}
      </View>
      {problem && <Text style={[s.badge, s.warn, { marginTop: 0 }]}>{problem}</Text>}
      <View style={[s.row, { marginVertical: 0 }]}>
        <Pressable disabled={busy} onPress={save} style={[s.button, { marginTop: 0 }, busy && { opacity: 0.6 }]}><Text style={s.buttonText}>{busy ? "Saving…" : "Save payment"}</Text></Pressable>
        <Pressable onPress={onCancel} style={[s.button, s.buttonGhost, { marginTop: 0 }]}><Text style={s.buttonGhostText}>Cancel</Text></Pressable>
      </View>
    </View>
  );
}

function Tile({ s, label, value, sub, warn }: { s: S; label: string; value: string; sub: string; warn?: boolean }) {
  const theme = useTheme();
  return (
    <View style={[s.stat, { minWidth: 150 }]}>
      <Text style={s.statLabel}>{label}</Text>
      <Text style={s.statValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={[s.statLabel, warn && { color: theme.warn.fg, fontWeight: "700" }]}>{sub}</Text>
    </View>
  );
}
