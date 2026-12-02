import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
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
  type CommissionTier,
  type PricedLine,
} from "@fsc/core";
import { COMPANIES, type CompanySlug, type PriceBookItem } from "./src/sampleData";
import { CO_STATUS_LABEL, loadMe, loadPriceBook, loadProjects, loadSubcontractors, samplePriceBook, sampleProjects, saveChangeOrder,
  type Me, type ProjectView, type SubOption } from "./src/data";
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
  const [subOptions, setSubOptions] = useState<SubOption[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [company, setCompany] = useState<CompanySlug>("fivestar");
  const [dark, setDark] = useState(false);
  const [screen, setScreen] = useState<Screen>({ name: "projects" });

  const { width } = useWindowDimensions();
  const wide = width >= 1000; // desktop layout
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
      const [p, pb, so] = await Promise.all([loadProjects(), loadPriceBook(), loadSubcontractors()]);
      setProjects(p);
      setPriceBook(pb);
      setSubOptions(so);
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
    setSubOptions([{ id: "wcp", name: "West Coast Pavingstone", trades: ["concrete", "pavers"] }, { id: "dss", name: "DSS Landscape", trades: ["sod", "lighting", "planting"] }]);
    setMe(null);
    setMode("sample");
  };

  if (mode === "loading") {
    return <View style={s.center}><ActivityIndicator size="large" color={theme.primary} /></View>;
  }
  if (mode === "signedOut") return <SignIn onPreview={startSample} />;

  const project = "id" in screen ? projects.find((p) => p.id === screen.id) : undefined;
  const switchCompany = (c: CompanySlug) => { setCompany(c); setScreen({ name: "projects" }); setToast(null); };

  const signOut = () => (mode === "sample" ? setMode("signedOut") : supabase.auth.signOut());
  const content = (
    <>
      {error && <Text style={[s.badge, s.warn]}>Couldn't load data: {error}</Text>}
      {toast && <Pressable onPress={() => setToast(null)}><Text style={[s.badge, s.good, { marginBottom: 12 }]}>✓ {toast}</Text></Pressable>}
      {screen.name === "projects" && (wide
        ? <ProjectTable projects={projects.filter((p) => p.company === company)} s={s}
            onOpen={(id) => setScreen({ name: "project", id })} onRefresh={mode === "live" ? loadLive : undefined} />
        : <ProjectList projects={projects.filter((p) => p.company === company)} s={s}
            onOpen={(id) => setScreen({ name: "project", id })} onRefresh={mode === "live" ? loadLive : undefined} />)}
      {screen.name === "project" && project && (
        <ProjectDetail project={project} s={s} wide={wide} onBack={() => setScreen({ name: "projects" })}
          onNewCO={() => setScreen({ name: "changeOrder", id: project.id })} />
      )}
      {screen.name === "changeOrder" && project && (
        <View style={wide ? { maxWidth: 760 } : undefined}>
          <ChangeOrderBuilder project={project} priceBook={priceBook} subs={subOptions} tiers={me?.coTiers} canSave={mode === "live"} s={s}
            onBack={() => setScreen({ name: "project", id: project.id })}
            onSaved={async (n) => { await loadLive(); setScreen({ name: "project", id: project.id }); setToast(`Change order ${n} saved`); }} />
        </View>
      )}
    </>
  );
  const sampleBanner = mode === "sample" && (
    <View style={s.sampleBanner}><Text style={s.sampleText}>Preview with SAMPLE data. Sign in to see the live database.</Text></View>
  );

  if (wide) {
    const nav: [string, boolean][] = [["Projects", true], ["Leads", false], ["Change orders", false], ["Payouts", false],
      ["Subcontractors", false], ["Price book", false], ["Reports", false]];
    return (
      <ThemeContext.Provider value={theme}>
        <StatusBar style={dark ? "light" : "dark"} />
        <View style={s.desk}>
          <View style={s.sidebar}>
            <View style={s.brandBlock}>
              <Text style={s.brandName}>{COMPANIES[company].name}</Text>
              <Text style={s.brandSub}>CSLB #{COMPANIES[company].license}</Text>
              {available.length > 1 && (
                <View style={[s.segment, { marginTop: 14 }]}>
                  {available.map((c) => (
                    <Pressable key={c} onPress={() => switchCompany(c)} style={[s.segmentBtn, company === c && s.segmentBtnOn]}>
                      <Text style={[s.segmentText, company === c && s.segmentTextOn]}>{COMPANIES[c].name.split(" ")[0]}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
            {nav.map(([label, live]) => (
              <Pressable key={label} disabled={!live} onPress={() => setScreen({ name: "projects" })}
                style={[s.navRow, live && s.navRowOn]}>
                <Text style={[s.navText, live && s.navTextOn, !live && { opacity: 0.55 }]}>{label}</Text>
                {!live && <Text style={s.soon}>soon</Text>}
              </Pressable>
            ))}
            <View style={{ flex: 1 }} />
            <Pressable onPress={() => setDark(!dark)} style={s.navRow} accessibilityLabel="Toggle dark mode">
              <Text style={s.navText}>{dark ? "☀  Light mode" : "☾  Dark mode"}</Text>
            </Pressable>
            <View style={s.userRow}>
              <View style={s.avatar}><Text style={s.avatarText}>{(me?.name ?? "S").slice(0, 1)}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={s.navTextOn} numberOfLines={1}>{me?.name ?? "Sample preview"}</Text>
                <Pressable onPress={signOut}><Text style={s.link}>{me ? "Sign out" : "Sign in"}</Text></Pressable>
              </View>
            </View>
          </View>
          <View style={s.deskMain}>
            <View style={s.deskPanel}>
              {sampleBanner}
              <ScrollView contentContainerStyle={s.deskBody}>{content}</ScrollView>
            </View>
          </View>
        </View>
      </ThemeContext.Provider>
    );
  }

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
              <Pressable onPress={signOut} style={s.iconBtn}>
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
          {sampleBanner}
          <ScrollView contentContainerStyle={s.body}>{content}</ScrollView>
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

function ProjectTable({ projects, s, onOpen, onRefresh }:
  { projects: ProjectView[]; s: S; onOpen: (id: string) => void; onRefresh?: () => void }) {
  const [query, setQuery] = useState("");
  const theme = useTheme();
  const shown = projects.filter((p) => `${p.client} ${p.name} ${p.city} ${p.salesperson} ${p.pm}`.toLowerCase().includes(query.toLowerCase()));
  const cols: [string, number, "left" | "right"][] = [["Client · project", 2.4, "left"], ["Status", 1.3, "left"], ["Sales", 1.2, "left"],
    ["PM", 1.2, "left"], ["Contract", 1, "right"], ["Balance", 1, "right"], ["Cost", 0.7, "right"]];
  return (
    <View>
      <View style={s.titleRow}>
        <Text style={s.title}>Projects</Text>
        <View style={[s.row, { alignItems: "center" }]}>
          <TextInput style={s.search} placeholder="Search projects"
            placeholderTextColor={theme.textMuted} value={query} onChangeText={setQuery} />
          {onRefresh && <Pressable onPress={onRefresh} style={[s.button, s.buttonGhost, { marginTop: 0 }]}><Text style={s.buttonGhostText}>Refresh</Text></Pressable>}
        </View>
      </View>
      <Text style={[s.muted, { marginBottom: 16 }]}>{shown.length} project{shown.length === 1 ? "" : "s"}</Text>
      <View style={s.table}>
        <View style={[s.tr, s.thRow]}>
          {cols.map(([label, flex, align]) => <Text key={label} style={[s.th, { flex, textAlign: align }]}>{label}</Text>)}
        </View>
        {shown.length === 0 && <Text style={[s.muted, { padding: 16 }]}>No projects match.</Text>}
        {shown.map((p) => {
          const t = totals(p.lines);
          const paid = p.payments.reduce((a, b) => a + b, 0);
          const cos = p.changeOrders.filter((c) => c.signed).reduce((a, c) => a + c.price, 0);
          return (
            <Pressable key={p.id} onPress={() => onOpen(p.id)} style={({ hovered }: any) => [s.tr, hovered && s.trHover]}>
              <View style={{ flex: 2.4 }}>
                <Text style={s.tdStrong} numberOfLines={1}>{p.client}</Text>
                <Text style={s.tdMuted} numberOfLines={1}>{p.name}{p.city ? ` · ${p.city}` : ""}</Text>
              </View>
              <View style={{ flex: 1.3, alignItems: "flex-start" }}><Text style={s.statusPill} numberOfLines={1}>{p.status}</Text></View>
              <Text style={[s.td, { flex: 1.2 }]} numberOfLines={1}>{p.salesperson}</Text>
              <Text style={[s.td, { flex: 1.2 }]} numberOfLines={1}>{p.pm}</Text>
              <Text style={[s.td, { flex: 1, textAlign: "right" }]}>{whole(t.price + cos)}</Text>
              <Text style={[s.tdStrong, { flex: 1, textAlign: "right" }]}>{whole(t.price + cos - paid)}</Text>
              <Text style={[s.td, { flex: 0.7, textAlign: "right" }]}>{p.subs.length ? pct(t.costPct) : "–"}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function ProjectDetail({ project, s, wide, onBack, onNewCO }: { project: ProjectView; s: S; wide: boolean; onBack: () => void; onNewCO: () => void }) {
  const c = COMPANIES[project.company];
  const [tab, setTab] = useState<"overview" | "ledger" | "subs" | "cos">(wide ? "ledger" : "overview");
  const signedCOs = project.changeOrders.filter((co) => co.signed);
  const subName = Object.fromEntries(project.subs.map((x) => [x.id, x.name]));
  const ledger = projectLedger(
    { original: totals(project.lines).price, approvedChangeOrders: signedCOs.map((co) => co.price), payments: project.payments },
    Object.fromEntries(project.subs.map((x) => [x.id, {
      original: x.total, approvedChangeOrders: x.changeOrderCost ? [x.changeOrderCost] : [], payments: x.paid ? [x.paid] : [],
    }])),
  );
  const unsigned = project.subs.filter((x) => !x.signed).length;
  const tabs: [typeof tab, string][] = [
    ...(wide ? [] : [["overview", "Overview"]] as [typeof tab, string][]),
    ["ledger", "Ledger"], ["subs", `Subs ${project.subs.length}`], ["cos", wide ? `Change orders ${project.changeOrders.length}` : `COs ${project.changeOrders.length}`]];
  const activeTab = wide && tab === "overview" ? "ledger" : tab;

  const hero = (
    <View style={[s.hero, wide && { flex: 1.4, marginBottom: 0 }]}>
      <Text style={s.heroLabel}>Balance due</Text>
      <Text style={s.heroValue} numberOfLines={1} adjustsFontSizeToFit>{whole(ledger.client.balance)}</Text>
      <Text style={s.heroSub}>of {whole(ledger.client.revised)} · paid {whole(ledger.client.paid)}</Text>
    </View>
  );
  const stats = (
    <>
      <Stat s={s} label="Gross profit" value={whole(ledger.grossProfit)} />
      <Stat s={s} label="Job cost" value={project.subs.length ? pct(ledger.costPct) : "–"} />
    </>
  );
  const warning = unsigned > 0 && (
    <Text style={[s.badge, s.warn]}>{unsigned} sub contract{unsigned > 1 ? "s" : ""} not signed: payments on hold</Text>
  );

  const tabBar = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs}>
      {tabs.map(([key, label]) => (
        <Pressable key={key} onPress={() => setTab(key)} style={[s.tab, activeTab === key && s.tabOn]}>
          <Text style={[s.tabText, activeTab === key && s.tabTextOn]}>{label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );

  const tabContent = (
    <>
      {activeTab === "overview" && (
        <View>
          {hero}
          <View style={s.statRow}>{stats}</View>
          <Text style={s.h2}>Details</Text>
          <View style={s.rowWrap}>
            <Text style={s.prop}>● {project.status}</Text>
            <Text style={s.prop}>Sales · {project.salesperson}</Text>
            <Text style={s.prop}>PM · {project.pm}</Text>
            <Text style={s.prop}>CSLB #{c.license}</Text>
          </View>
          {warning}
        </View>
      )}
      {activeTab === "ledger" && (
        <View style={wide ? s.gridTwo : { marginTop: 4 }}>
          <View style={wide && s.gridItem}><LedgerCard s={s} name="Client" row={ledger.client} /></View>
          {Object.entries(ledger.subs).map(([id, r]) => (
            <View key={id} style={wide && s.gridItem}><LedgerCard s={s} name={subName[id] ?? id} row={r} /></View>
          ))}
        </View>
      )}
      {activeTab === "subs" && (
        <View style={wide ? s.gridTwo : { marginTop: 4 }}>
          {project.subs.length === 0 && <Text style={s.muted}>No subs assigned yet.</Text>}
          {project.subs.map((sc) => (
            <View key={sc.id} style={[s.card, wide && s.gridItem]}>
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
      {activeTab === "cos" && (
        <View style={{ marginTop: 4 }}>
          {project.changeOrders.length === 0 && <Text style={s.muted}>No change orders yet.</Text>}
          {project.changeOrders.map((co) => (
            <View key={co.title} style={[s.card, s.titleRow]}>
              <Text style={s.body1}>{co.title}</Text>
              <View style={[s.row, { marginVertical: 0, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }]}>
                {co.flagged && <Text style={[s.badge, s.warn, { marginTop: 0 }]}>Flagged for review</Text>}
                <Text style={[s.badge, { marginTop: 0 }, co.signed ? s.good : co.status === "approved" ? s.info : s.notice]}>
                  {co.internal ? `Internal · cost ${whole(co.cost)}` : whole(co.price)} · {CO_STATUS_LABEL[co.status]}
                </Text>
              </View>
            </View>
          ))}
          {!wide && <Pressable style={s.button} onPress={onNewCO}><Text style={s.buttonText}>+ New change order</Text></Pressable>}
        </View>
      )}
    </>
  );

  if (wide) {
    const props: [string, string][] = [["Status", project.status], ["Salesperson", project.salesperson], ["Project manager", project.pm],
      ["Location", project.city || "–"], ["Company", c.name], ["CSLB license", `#${c.license}`]];
    return (
      <View>
        <Pressable onPress={onBack}><Text style={s.crumb}>‹ Projects</Text></Pressable>
        <View style={[s.titleRow, { alignItems: "flex-end", marginTop: 6 }]}>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>{project.client}</Text>
            <Text style={s.muted}>{project.name}{project.city ? ` · ${project.city}` : ""}</Text>
          </View>
          <Pressable style={[s.button, { marginTop: 0 }]} onPress={onNewCO}><Text style={s.buttonText}>+ New change order</Text></Pressable>
        </View>
        <View style={s.hairline} />
        <View style={s.twoCol}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={[s.row, { gap: 12, marginVertical: 0 }]}>{hero}{stats}</View>
            {tabBar}
            {tabContent}
          </View>
          <View style={s.rail}>
            {props.map(([label, value]) => (
              <View key={label} style={s.railItem}>
                <Text style={s.statLabel}>{label}</Text>
                <Text style={s.railValue}>{value}</Text>
              </View>
            ))}
            {warning}
          </View>
        </View>
      </View>
    );
  }

  return (
    <View>
      <Pressable onPress={onBack} style={s.backBtn}><Text style={s.backText}>‹</Text></Pressable>
      <Text style={s.eyebrow}>{c.name} · #{project.id.slice(0, 6).toUpperCase()}</Text>
      <Text style={s.title}>{project.client}</Text>
      <Text style={s.muted}>{project.name}{project.city ? ` · ${project.city}` : ""}</Text>
      {tabBar}
      {tabContent}
    </View>
  );
}

type BuilderLine = PricedLine & { itemId: string; subId?: string };

function ChangeOrderBuilder({ project, priceBook, subs, tiers, canSave, s, onBack, onSaved }: {
  project: ProjectView; priceBook: PriceBookItem[]; subs: SubOption[]; tiers?: CommissionTier[]; canSave: boolean;
  s: S; onBack: () => void; onSaved: (number: number) => void;
}) {
  const theme = useTheme();
  const [title, setTitle] = useState("");
  const [reason, setReason] = useState("");
  const [origin, setOrigin] = useState<"client" | "sub" | "pm">("client");
  const [lines, setLines] = useState<BuilderLine[]>([]);
  const [itemId, setItemId] = useState(priceBook[0]?.id ?? "");
  const [qty, setQty] = useState("1");
  const [price, setPrice] = useState("");
  const [internal, setInternal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // Default each new line to the sub already on the job for that trade.
  const defaultSub = (trade?: string) =>
    project.subs.find((x) => subs.find((o) => o.id === x.id)?.trades.includes(trade ?? ""))?.id ?? project.subs[0]?.id;

  const addLine = (sign: 1 | -1) => {
    const item = priceBook.find((i) => i.id === itemId);
    const q = Number(qty) || 0;
    if (!item || !q) return;
    const unitPrice = price ? Math.round(Number(price) * 100) : item.unitPrice;
    setLines([...lines, { id: `${Date.now()}`, itemId: item.id, description: item.name, quantity: sign * q, unit: item.unit,
      unitCost: item.unitCost, unitPrice: internal ? 0 : unitPrice, trade: item.trade, subId: defaultSub(item.trade) }]);
    setPrice("");
  };
  const setLineSub = (id: string, subId: string) => setLines(lines.map((l) => (l.id === id ? { ...l, subId } : l)));
  const removeLine = (id: string) => setLines(lines.filter((l) => l.id !== id));

  const co: ChangeOrderInput = { type: internal ? "internal" : "client_billed", origin, lines };
  const t = useMemo(() => totals(lines), [lines]);
  const commission = changeOrderCommission(co, tiers);
  const hint = nextTierHint(co, tiers);
  const flags = ownerReviewFlags(co);

  const save = async (approve: boolean) => {
    setProblem(null);
    if (!title.trim()) return setProblem("Give the change order a short title, like \"Add landscape lighting\".");
    if (lines.length === 0) return setProblem("Add at least one line from the price book.");
    if (lines.some((l) => !l.subId)) return setProblem("Choose which sub does the work on every line.");
    setSaving(true);
    try {
      const number = await saveChangeOrder({
        projectId: project.id, title, reason, type: internal ? "internal" : "client_billed", origin, approve,
        ownerFlagged: flags.flagged,
        lines: lines.map((l) => ({ priceBookItemId: l.itemId, description: l.description, quantity: l.quantity, unit: l.unit,
          unitCost: l.unitCost, unitPrice: l.unitPrice, subcontractorId: l.subId })),
      });
      onSaved(number);
    } catch (e: any) {
      setProblem(e?.message ?? String(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View>
      <Pressable onPress={onBack}><Text style={s.crumb}>‹ Back to project</Text></Pressable>
      <Text style={[s.title, { marginTop: 6 }]}>New change order</Text>
      <Text style={s.muted}>{project.client} · {project.name}</Text>

      <Text style={s.h2}>What is it</Text>
      <TextInput style={[s.input, { flex: 0 }]} value={title} onChangeText={setTitle} placeholder="Title, e.g. Add landscape lighting"
        placeholderTextColor={theme.textMuted} />
      <TextInput style={[s.input, { flex: 0, marginTop: 8, minHeight: 64 }]} value={reason} onChangeText={setReason} multiline
        placeholder="Reason or notes (optional)" placeholderTextColor={theme.textMuted} />
      <View style={s.rowWrap}>
        {(["client", "sub", "pm"] as const).map((o) => (
          <Pressable key={o} onPress={() => setOrigin(o)} style={[s.chip, { marginTop: 8 }, origin === o && s.chipOn]}>
            <Text style={[s.chipText, origin === o && s.chipTextOn]}>
              {o === "client" ? "Client asked" : o === "sub" ? "Sub found something" : "PM upsell"}
            </Text>
          </Pressable>
        ))}
      </View>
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

      {lines.length > 0 && <Text style={s.h2}>Lines</Text>}
      {lines.map((l) => (
        <View key={l.id} style={s.card}>
          <View style={s.titleRow}>
            <Text style={s.body1}>{l.quantity > 0 ? "+" : "−"} {Math.abs(l.quantity)} {l.unit} · {l.description}</Text>
            <Pressable onPress={() => removeLine(l.id)}><Text style={s.link}>Remove</Text></Pressable>
          </View>
          <Text style={s.muted}>Client {formatUSD(Math.round(l.quantity * l.unitPrice))} · Sub cost {formatUSD(Math.round(l.quantity * l.unitCost))}</Text>
          <Text style={[s.statLabel, { marginTop: 8 }]}>Sub doing the work</Text>
          <View style={s.rowWrap}>
            {subs.map((o) => (
              <Pressable key={o.id} onPress={() => setLineSub(l.id, o.id)} style={[s.chip, { marginTop: 6 }, l.subId === o.id && s.chipOn]}>
                <Text style={[s.chipText, l.subId === o.id && s.chipTextOn]}>{o.name}</Text>
              </Pressable>
            ))}
          </View>
        </View>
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
            ? `${formatUSD(commission.total)} (${formatUSD(commission.immediate)} when paid + ${formatUSD(commission.monthEndBonus)} month-end bonus)`
            : `none (${commission.reason})`}
        </Text>
        {hint && <Text style={[s.badge, s.info]}>Raise the price {formatUSD(hint.raisePriceBy)} to reach the {(hint.toRate * 100).toFixed(0)}% tier</Text>}
        {flags.flagged && <Text style={[s.badge, s.warn]}>Tim will be flagged to review: {flags.reasons.join("; ")}</Text>}
      </View>

      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
      {canSave ? (
        <View style={s.row}>
          <Pressable style={[s.button, saving && { opacity: 0.6 }]} disabled={saving} onPress={() => save(true)}>
            <Text style={s.buttonText}>{saving ? "Saving…" : "Approve change order"}</Text>
          </Pressable>
          <Pressable style={[s.button, s.buttonGhost]} disabled={saving} onPress={() => save(false)}>
            <Text style={s.buttonGhostText}>Save as draft</Text>
          </Pressable>
        </View>
      ) : (
        <Text style={[s.badge, s.notice]}>Sign in to save change orders. The sample preview doesn't save.</Text>
      )}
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
    desk: { flex: 1, flexDirection: "row", backgroundColor: t.bg },
    sidebar: { width: 248, padding: 12, gap: 2 },
    brandBlock: { backgroundColor: t.header, borderRadius: 18, padding: 16, marginBottom: 14 },
    brandName: { color: t.onHeader, fontSize: 17, fontWeight: "800", letterSpacing: -0.2 },
    brandSub: { color: t.onHeader, opacity: 0.75, fontSize: 12, marginTop: 2 },
    navRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10 },
    navRowOn: { backgroundColor: t.surface, borderWidth: 1, borderColor: t.border },
    navText: { color: t.textMuted, fontSize: 14, fontWeight: "500" },
    navTextOn: { color: t.text, fontSize: 14, fontWeight: "700" },
    soon: { fontSize: 10, color: t.textMuted, borderWidth: 1, borderColor: t.border, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1 },
    userRow: { flexDirection: "row", alignItems: "center", gap: 10, padding: 10, marginTop: 6, borderTopWidth: 1, borderTopColor: t.border },
    avatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: t.primary, alignItems: "center", justifyContent: "center" },
    avatarText: { color: t.onPrimary, fontWeight: "800" },
    deskMain: { flex: 1, paddingVertical: 8, paddingRight: 8 },
    deskPanel: { flex: 1, backgroundColor: t.surface, borderRadius: 18, borderWidth: 1, borderColor: t.border, overflow: "hidden" },
    deskBody: { paddingHorizontal: 40, paddingVertical: 32, maxWidth: 1280, width: "100%", alignSelf: "center" },
    table: { borderWidth: 1, borderColor: t.border, borderRadius: 16, overflow: "hidden" },
    thRow: { backgroundColor: t.bg },
    tr: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: t.border },
    trHover: { backgroundColor: t.primarySoft },
    th: { fontSize: 12, fontWeight: "700", color: t.textMuted, textTransform: "uppercase", letterSpacing: 0.6 },
    td: { fontSize: 14, color: t.text },
    tdStrong: { fontSize: 14, color: t.text, fontWeight: "700" },
    tdMuted: { fontSize: 13, color: t.textMuted, marginTop: 2 },
    search: { width: 280, backgroundColor: t.bg, color: t.text, borderWidth: 1, borderColor: t.border, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10, fontSize: 14 },
    crumb: { color: t.textMuted, fontWeight: "600", fontSize: 14 },
    hairline: { height: 1, backgroundColor: t.border, marginVertical: 20 },
    twoCol: { flexDirection: "row", gap: 32, alignItems: "flex-start" },
    rail: { width: 260, gap: 0 },
    railItem: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: t.border },
    railValue: { fontSize: 15, color: t.text, fontWeight: "600", marginTop: 3 },
    gridTwo: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 4 },
    gridItem: { flexBasis: "48%", flexGrow: 1, minWidth: 280 },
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
