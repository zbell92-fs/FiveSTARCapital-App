import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  changeOrderCommission,
  formatUSD,
  nextTierHint,
  ownerReviewFlags,
  projectLedger,
  totals,
  type ChangeOrderInput,
  type PricedLine,
} from "@fsc/core";
import { COMPANIES, type CompanySlug, type PriceBookItem } from "./src/sampleData";
import { loadMe, loadPriceBook, loadProjects, samplePriceBook, sampleProjects, type Me, type ProjectView } from "./src/data";
import { supabase } from "./src/supabase";
import { SignIn } from "./src/SignIn";
import { makeTheme, ThemeContext, useTheme, type Theme } from "./src/theme";

type Screen = { name: "projects" } | { name: "project"; id: string } | { name: "changeOrder"; id: string };
type Mode = "loading" | "signedOut" | "live" | "sample";

const pct = (v: number | null) => (v === null ? "–" : `${(v * 100).toFixed(1)}%`);
const whole = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

// Per-device preferences (company and dark mode). Storage can be unavailable; the app works without it.
const PREFS_KEY = "fsc.prefs";
async function readPrefs(): Promise<{ company?: CompanySlug; dark?: boolean }> {
  try { return JSON.parse((await AsyncStorage.getItem(PREFS_KEY)) ?? "{}"); } catch { return {}; }
}
async function writePrefs(p: { company: CompanySlug; dark: boolean }) {
  try { await AsyncStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch { /* ignore */ }
}

export default function App() {
  const [mode, setMode] = useState<Mode>("loading");
  const [me, setMe] = useState<Me | null>(null);
  const [projects, setProjects] = useState<ProjectView[]>([]);
  const [priceBook, setPriceBook] = useState<PriceBookItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [company, setCompany] = useState<CompanySlug>("fivestar");
  const [dark, setDark] = useState(false);
  const [screen, setScreen] = useState<Screen>({ name: "projects" });

  const theme = useMemo(() => makeTheme(company, dark), [company, dark]);
  const s = useMemo(() => makeStyles(theme), [theme]);
  const available: CompanySlug[] = me?.companies ?? ["fivestar", "capital"];

  useEffect(() => { readPrefs().then((p) => { if (p.company) setCompany(p.company); if (p.dark) setDark(true); }); }, []);
  useEffect(() => { writePrefs({ company, dark }); }, [company, dark]);
  // A person who works for only one company is always in that company.
  useEffect(() => { if (!available.includes(company)) setCompany(available[0]!); }, [available.join(","), company]);

  const loadLive = useCallback(async () => {
    setError(null);
    try {
      const who = await loadMe();
      if (!who) { setMode("signedOut"); return; }
      setMe(who);
      const [p, pb] = await Promise.all([loadProjects(), loadPriceBook()]);
      setProjects(p);
      setPriceBook(pb);
      setMode("live");
    } catch (e: any) {
      setError(e?.message ?? String(e));
      setMode("live");
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => (data.session ? loadLive() : setMode("signedOut")));
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN") loadLive();
      if (event === "SIGNED_OUT") { setMode("signedOut"); setMe(null); setProjects([]); }
    });
    return () => sub.subscription.unsubscribe();
  }, [loadLive]);

  const startSample = () => {
    setProjects(sampleProjects());
    setPriceBook(samplePriceBook());
    setMe(null);
    setMode("sample");
  };

  if (mode === "loading") {
    return <View style={s.center}><ActivityIndicator size="large" color={theme.primary} /></View>;
  }
  if (mode === "signedOut") return <SignIn onPreview={startSample} />;

  const project = "id" in screen ? projects.find((p) => p.id === screen.id) : undefined;
  const switchCompany = (c: CompanySlug) => { setCompany(c); setScreen({ name: "projects" }); };

  return (
    <ThemeContext.Provider value={theme}>
      <SafeAreaView style={[s.root, { backgroundColor: theme.header }]}>
        <StatusBar style={theme.onHeader === "#ffffff" || dark ? "light" : "dark"} />
        <View style={s.header}>
          <View style={s.headerTop}>
            <View>
              <Text style={s.companyName}>{COMPANIES[company].name}</Text>
              <Text style={s.headerSub}>{me ? me.name : "Sample preview"}</Text>
            </View>
            <View style={s.headerActions}>
              <Pressable onPress={() => setDark(!dark)} style={s.iconBtn} accessibilityLabel="Toggle dark mode">
                <Text style={s.iconBtnText}>{dark ? "☀" : "☾"}</Text>
              </Pressable>
              <Pressable onPress={() => (mode === "sample" ? setMode("signedOut") : supabase.auth.signOut())} style={s.iconBtn}>
                <Text style={s.iconBtnText}>{me ? "Sign out" : "Sign in"}</Text>
              </Pressable>
            </View>
          </View>
          {available.length > 1 && (
            <View style={s.segment}>
              {available.map((c) => (
                <Pressable key={c} onPress={() => switchCompany(c)} style={[s.segmentBtn, company === c && s.segmentBtnOn]}>
                  <Text style={[s.segmentText, company === c && s.segmentTextOn]}>{COMPANIES[c].name.split(" ")[0]}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </View>
        <View style={s.page}>
          {mode === "sample" && (
            <View style={s.sampleBanner}><Text style={s.sampleText}>Preview with SAMPLE data. Sign in to see the live database.</Text></View>
          )}
          <ScrollView contentContainerStyle={s.body}>
            {error && <Text style={[s.badge, s.warn]}>Couldn't load data: {error}</Text>}
            {screen.name === "projects" && (
              <ProjectList projects={projects.filter((p) => p.company === company)} s={s}
                onOpen={(id) => setScreen({ name: "project", id })} onRefresh={mode === "live" ? loadLive : undefined} />
            )}
            {screen.name === "project" && project && (
              <ProjectDetail project={project} s={s} onBack={() => setScreen({ name: "projects" })}
                onNewCO={() => setScreen({ name: "changeOrder", id: project.id })} />
            )}
            {screen.name === "changeOrder" && project && (
              <ChangeOrderBuilder project={project} priceBook={priceBook} s={s}
                onBack={() => setScreen({ name: "project", id: project.id })} />
            )}
          </ScrollView>
        </View>
      </SafeAreaView>
    </ThemeContext.Provider>
  );
}

type S = ReturnType<typeof makeStyles>;

function ProjectList({ projects, s, onOpen, onRefresh }:
  { projects: ProjectView[]; s: S; onOpen: (id: string) => void; onRefresh?: () => void }) {
  return (
    <View>
      <View style={s.titleRow}>
        <Text style={s.title}>Projects</Text>
        {onRefresh && <Pressable onPress={onRefresh}><Text style={s.link}>Refresh</Text></Pressable>}
      </View>
      {projects.length === 0 && <Text style={s.muted}>No projects here yet.</Text>}
      {projects.map((p) => {
        const t = totals(p.lines);
        return (
          <Pressable key={p.id} onPress={() => onOpen(p.id)} style={s.card}>
            <View style={s.titleRow}>
              <Text style={s.cardTitle}>{p.client}</Text>
              <Text style={s.statusPill}>{p.status}</Text>
            </View>
            <Text style={s.muted}>{p.name} · {p.city}</Text>
            <Text style={s.muted}>Sales {p.salesperson} · PM {p.pm}</Text>
            <View style={s.divider} />
            <View style={s.titleRow}>
              <Text style={s.money}>{whole(t.price)}</Text>
              <Text style={s.muted}>cost {pct(t.costPct)}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

function ProjectDetail({ project, s, onBack, onNewCO }: { project: ProjectView; s: S; onBack: () => void; onNewCO: () => void }) {
  const c = COMPANIES[project.company];
  const [tab, setTab] = useState<"overview" | "ledger" | "subs" | "cos">("overview");
  const signedCOs = project.changeOrders.filter((co) => co.signed);
  const subName = Object.fromEntries(project.subs.map((x) => [x.id, x.name]));
  const ledger = projectLedger(
    { original: totals(project.lines).price, approvedChangeOrders: signedCOs.map((co) => co.price), payments: project.payments },
    Object.fromEntries(project.subs.map((x) => [x.id, {
      original: x.total, approvedChangeOrders: x.changeOrderCost ? [x.changeOrderCost] : [], payments: x.paid ? [x.paid] : [],
    }])),
  );
  const unsigned = project.subs.filter((x) => !x.signed).length;
  const tabs: [typeof tab, string][] = [["overview", "Overview"], ["ledger", "Ledger"], ["subs", `Subs ${project.subs.length}`], ["cos", `COs ${project.changeOrders.length}`]];

  return (
    <View>
      <Pressable onPress={onBack} style={s.backBtn}><Text style={s.backText}>‹</Text></Pressable>
      <Text style={s.eyebrow}>{c.name} · #{project.id.slice(0, 6).toUpperCase()}</Text>
      <Text style={s.title}>{project.client}</Text>
      <Text style={s.muted}>{project.name}{project.city ? ` · ${project.city}` : ""}</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs}>
        {tabs.map(([key, label]) => (
          <Pressable key={key} onPress={() => setTab(key)} style={[s.tab, tab === key && s.tabOn]}>
            <Text style={[s.tabText, tab === key && s.tabTextOn]}>{label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {tab === "overview" && (
        <View>
          <View style={s.hero}>
            <Text style={s.heroLabel}>Balance due</Text>
            <Text style={s.heroValue} numberOfLines={1} adjustsFontSizeToFit>{whole(ledger.client.balance)}</Text>
            <Text style={s.heroSub}>of {whole(ledger.client.revised)} · paid {whole(ledger.client.paid)}</Text>
          </View>
          <View style={s.statRow}>
            <Stat s={s} label="Gross profit" value={whole(ledger.grossProfit)} />
            <Stat s={s} label="Job cost" value={project.subs.length ? pct(ledger.costPct) : "–"} />
          </View>
          <Text style={s.h2}>Details</Text>
          <View style={s.rowWrap}>
            <Text style={s.prop}>● {project.status}</Text>
            <Text style={s.prop}>Sales · {project.salesperson}</Text>
            <Text style={s.prop}>PM · {project.pm}</Text>
            <Text style={s.prop}>CSLB #{c.license}</Text>
          </View>
          {unsigned > 0 && <Text style={[s.badge, s.warn]}>{unsigned} sub contract{unsigned > 1 ? "s" : ""} not signed: payments on hold</Text>}
        </View>
      )}

      {tab === "ledger" && (
        <View style={{ marginTop: 4 }}>
          <LedgerCard s={s} name="Client" row={ledger.client} />
          {Object.entries(ledger.subs).map(([id, r]) => <LedgerCard key={id} s={s} name={subName[id] ?? id} row={r} />)}
        </View>
      )}

      {tab === "subs" && (
        <View style={{ marginTop: 4 }}>
          {project.subs.length === 0 && <Text style={s.muted}>No subs assigned yet.</Text>}
          {project.subs.map((sc) => (
            <View key={sc.id} style={s.card}>
              <View style={s.titleRow}>
                <Text style={s.cardTitle}>{sc.name}</Text>
                <Text style={s.money}>{whole(sc.total)}</Text>
              </View>
              {sc.lines.map((l, i) => (
                <Text key={l.id || i} style={s.muted}>{l.description} · {l.quantity} {l.unit} × {formatUSD(l.unitCost)}</Text>
              ))}
              <Text style={s.muted}>Paid at {sc.milestones.map((m) => `${m.name} ${whole(m.amount)}`).join(", ")}</Text>
              <Text style={[s.badge, sc.signed ? s.good : s.warn]}>{sc.signed ? "Signed" : "Not signed: payments on hold"}</Text>
            </View>
          ))}
        </View>
      )}

      {tab === "cos" && (
        <View style={{ marginTop: 4 }}>
          {project.changeOrders.length === 0 && <Text style={s.muted}>No change orders yet.</Text>}
          {project.changeOrders.map((co) => (
            <View key={co.title} style={[s.card, s.titleRow]}>
              <Text style={s.body1}>{co.title}</Text>
              <Text style={[s.badge, { marginTop: 0 }, co.signed ? s.good : s.notice]}>{whole(co.price)} · {co.signed ? "Signed" : "Pending"}</Text>
            </View>
          ))}
          <Pressable style={s.button} onPress={onNewCO}><Text style={s.buttonText}>+ New change order</Text></Pressable>
        </View>
      )}
    </View>
  );
}

function ChangeOrderBuilder({ project, priceBook, s, onBack }: { project: ProjectView; priceBook: PriceBookItem[]; s: S; onBack: () => void }) {
  const theme = useTheme();
  const [lines, setLines] = useState<PricedLine[]>([]);
  const [itemId, setItemId] = useState(priceBook[0]?.id ?? "");
  const [qty, setQty] = useState("1");
  const [price, setPrice] = useState("");
  const [internal, setInternal] = useState(false);

  const addLine = (sign: 1 | -1) => {
    const item = priceBook.find((i) => i.id === itemId);
    const q = Number(qty) || 0;
    if (!item || !q) return;
    const unitPrice = price ? Math.round(Number(price) * 100) : item.unitPrice;
    setLines([...lines, { id: `${Date.now()}`, description: item.name, quantity: sign * q, unit: item.unit,
      unitCost: item.unitCost, unitPrice: internal ? 0 : unitPrice, trade: item.trade }]);
  };

  const co: ChangeOrderInput = { type: internal ? "internal" : "client_billed", origin: "pm", lines };
  const t = useMemo(() => totals(lines), [lines]);
  const commission = changeOrderCommission(co);
  const hint = nextTierHint(co);
  const flags = ownerReviewFlags(co);

  return (
    <View>
      <Pressable onPress={onBack}><Text style={s.link}>‹ Back to project</Text></Pressable>
      <Text style={s.h1}>New change order</Text>
      <Text style={s.muted}>{project.client} · {project.name}</Text>

      <View style={s.row}>
        {[false, true].map((v) => (
          <Pressable key={String(v)} onPress={() => setInternal(v)} style={[s.chip, internal === v && s.chipOn]}>
            <Text style={[s.chipText, internal === v && s.chipTextOn]}>{v ? "Absorbed internally" : "Billed to client"}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={s.h2}>Add from price book</Text>
      <View style={s.rowWrap}>
        {priceBook.map((i) => (
          <Pressable key={i.id} onPress={() => setItemId(i.id)} style={[s.chip, itemId === i.id && s.chipOn]}>
            <Text style={[s.chipText, itemId === i.id && s.chipTextOn]}>{i.name}</Text>
          </Pressable>
        ))}
      </View>
      <View style={s.row}>
        <TextInput style={s.input} value={qty} onChangeText={setQty} keyboardType="numeric" placeholder="Qty" placeholderTextColor={theme.textMuted} />
        {!internal && (
          <TextInput style={s.input} value={price} onChangeText={setPrice} keyboardType="numeric" placeholderTextColor={theme.textMuted}
            placeholder={`Price/unit (${formatUSD(priceBook.find((i) => i.id === itemId)?.unitPrice ?? 0)})`} />
        )}
      </View>
      <View style={s.row}>
        <Pressable style={s.button} onPress={() => addLine(1)}><Text style={s.buttonText}>Add</Text></Pressable>
        <Pressable style={[s.button, s.buttonGhost]} onPress={() => addLine(-1)}><Text style={s.buttonGhostText}>Deduct (credit)</Text></Pressable>
      </View>

      {lines.map((l) => (
        <Text key={l.id} style={s.muted}>{l.quantity > 0 ? "+" : "−"} {Math.abs(l.quantity)} {l.unit} {l.description} · price {formatUSD(Math.round(l.quantity * l.unitPrice))} · cost {formatUSD(Math.round(l.quantity * l.unitCost))}</Text>
      ))}

      <View style={s.card}>
        <View style={s.statRow}>
          <Stat s={s} label="Client price" value={whole(t.price)} />
          <Stat s={s} label="Sub cost" value={whole(t.cost)} />
          <Stat s={s} label="Cost %" value={pct(t.costPct)} strong />
        </View>
        <Text style={s.body1}>Profit {formatUSD(t.profit)}</Text>
        <Text style={s.body1}>
          Commission: {commission.eligible
            ? `${formatUSD(commission.total)} (${formatUSD(commission.immediate)} now + ${formatUSD(commission.monthEndBonus)} month-end bonus)`
            : `none (${commission.reason})`}
        </Text>
        {hint && <Text style={[s.badge, s.info]}>Raise the price {formatUSD(hint.raisePriceBy)} to reach the {(hint.toRate * 100).toFixed(0)}% tier</Text>}
        {flags.flagged && <Text style={[s.badge, s.warn]}>Tim will be flagged to review: {flags.reasons.join("; ")}</Text>}
      </View>
    </View>
  );
}

function Stat({ s, label, value, strong }: { s: S; label: string; value: string; strong?: boolean }) {
  return (
    <View style={s.stat}>
      <Text style={s.statLabel}>{label}</Text>
      <Text style={[s.statValue, strong && s.statStrong]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}

type LedgerRowData = { original: number; changeOrders: number; revised: number; paid: number; balance: number };

function LedgerCard({ s, name, row }: { s: S; name: string; row: LedgerRowData }) {
  const cells: [string, number][] = [
    ["Contract", row.original], ["Change orders", row.changeOrders], ["Revised", row.revised], ["Paid", row.paid], ["Balance", row.balance],
  ];
  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>{name}</Text>
      <View style={s.ledgerGrid}>
        {cells.map(([label, value]) => (
          <View key={label} style={s.ledgerCell}>
            <Text style={s.statLabel}>{label}</Text>
            <Text style={[s.ledgerValue, label === "Balance" && s.statStrong]}>{formatUSD(value)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function makeStyles(t: Theme) {
  return StyleSheet.create({
    root: { flex: 1 },
    center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: t.bg },
    header: { backgroundColor: t.header, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, gap: 12 },
    headerTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
    headerActions: { flexDirection: "row", gap: 8 },
    companyName: { color: t.onHeader, fontSize: 20, fontWeight: "800", letterSpacing: 0.2 },
    headerSub: { color: t.onHeader, opacity: 0.75, fontSize: 13, marginTop: 2 },
    iconBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: "rgba(127,127,127,0.18)" },
    iconBtnText: { color: t.onHeader, fontWeight: "600", fontSize: 14 },
    segment: { flexDirection: "row", backgroundColor: "rgba(0,0,0,0.18)", borderRadius: 10, padding: 3, alignSelf: "flex-start" },
    segmentBtn: { paddingHorizontal: 18, paddingVertical: 7, borderRadius: 8 },
    segmentBtnOn: { backgroundColor: t.surface },
    segmentText: { color: t.onHeader, fontWeight: "600", opacity: 0.85 },
    segmentTextOn: { color: t.text, opacity: 1 },
    page: { flex: 1, backgroundColor: t.bg },
    sampleBanner: { backgroundColor: t.notice.bg, padding: 8 },
    sampleText: { color: t.notice.fg, fontSize: 12, textAlign: "center" },
    body: { padding: 16, paddingBottom: 48, maxWidth: 900, width: "100%", alignSelf: "center" },
    titleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
    h1: { fontSize: 24, fontWeight: "800", color: t.text, marginBottom: 4 },
    h2: { fontSize: 13, fontWeight: "700", color: t.textMuted, marginTop: 24, marginBottom: 8, textTransform: "uppercase", letterSpacing: 0.8 },
    body1: { color: t.text, fontSize: 15, marginVertical: 2, flexShrink: 1 },
    muted: { color: t.textMuted, marginVertical: 2 },
    link: { color: t.primary, fontWeight: "700", marginBottom: 8 },
    card: { backgroundColor: t.surface, borderRadius: 20, padding: 18, marginBottom: 12, borderWidth: 1, borderColor: t.border },
    title: { fontSize: 32, fontWeight: "800", color: t.text, letterSpacing: -0.8, marginBottom: 2 },
    eyebrow: { fontSize: 13, color: t.textMuted, fontWeight: "600", marginTop: 4 },
    backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: t.surface, borderWidth: 1, borderColor: t.border,
      alignItems: "center", justifyContent: "center", marginBottom: 12 },
    backText: { fontSize: 26, color: t.text, marginTop: -3 },
    tabs: { gap: 6, paddingVertical: 14 },
    tab: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999 },
    tabOn: { backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
    tabText: { color: t.textMuted, fontWeight: "600", fontSize: 15 },
    tabTextOn: { color: t.text },
    hero: { backgroundColor: t.primary, borderRadius: 24, padding: 22, marginBottom: 10 },
    heroLabel: { color: t.onPrimary, opacity: 0.85, fontWeight: "600", fontSize: 14 },
    heroValue: { color: t.onPrimary, fontWeight: "800", fontSize: 44, letterSpacing: -1.2, marginTop: 4 },
    heroSub: { color: t.onPrimary, opacity: 0.85, marginTop: 2 },
    prop: { backgroundColor: t.surfaceAlt, color: t.text, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, overflow: "hidden", fontSize: 14 },
    cardTitle: { fontSize: 17, fontWeight: "700", color: t.text, marginBottom: 2, flexShrink: 1 },
    money: { fontSize: 20, fontWeight: "800", color: t.text, letterSpacing: -0.4 },
    divider: { height: 1, backgroundColor: t.border, marginVertical: 10 },
    statusPill: { backgroundColor: t.primarySoft, color: t.dark ? t.primary : t.text, fontSize: 12, fontWeight: "700",
      paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, overflow: "hidden" },
    statRow: { flexDirection: "row", gap: 10, marginVertical: 12 },
    stat: { flex: 1, backgroundColor: t.surface, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: t.border },
    statLabel: { fontSize: 12, color: t.textMuted },
    statValue: { fontSize: 24, fontWeight: "800", color: t.text, marginTop: 4, letterSpacing: -0.5 },
    statStrong: { color: t.dark ? t.primary : t.text, fontWeight: "800" },
    ledgerGrid: { flexDirection: "row", flexWrap: "wrap", marginTop: 6 },
    ledgerCell: { width: "33.33%", minWidth: 110, paddingVertical: 5 },
    ledgerValue: { fontSize: 15, color: t.text },
    badge: { marginTop: 8, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, alignSelf: "flex-start", overflow: "hidden", fontSize: 13, fontWeight: "600" },
    good: { backgroundColor: t.good.bg, color: t.good.fg },
    warn: { backgroundColor: t.warn.bg, color: t.warn.fg },
    info: { backgroundColor: t.info.bg, color: t.info.fg },
    notice: { backgroundColor: t.notice.bg, color: t.notice.fg },
    row: { flexDirection: "row", gap: 8, marginVertical: 6 },
    rowWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: t.surfaceAlt },
    chipOn: { backgroundColor: t.primary },
    chipText: { color: t.text },
    chipTextOn: { color: t.onPrimary, fontWeight: "700" },
    input: { flex: 1, minWidth: 0, backgroundColor: t.surface, color: t.text, borderWidth: 1, borderColor: t.border, borderRadius: 14, padding: 14, fontSize: 16 },
    button: { backgroundColor: t.primary, paddingHorizontal: 22, paddingVertical: 14, borderRadius: 999, marginTop: 10, alignSelf: "flex-start" },
    buttonText: { color: t.onPrimary, fontWeight: "700" },
    buttonGhost: { backgroundColor: "transparent", borderWidth: 1.5, borderColor: t.primary },
    buttonGhostText: { color: t.primary, fontWeight: "700" },
  });
}
