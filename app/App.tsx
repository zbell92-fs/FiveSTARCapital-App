import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { StatusBar } from "expo-status-bar";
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

type Filter = CompanySlug | "both";
type Screen = { name: "projects" } | { name: "project"; id: string } | { name: "changeOrder"; id: string };
type Mode = "loading" | "signedOut" | "live" | "sample";

const pct = (v: number | null) => (v === null ? "–" : `${(v * 100).toFixed(1)}%`);

export default function App() {
  const [mode, setMode] = useState<Mode>("loading");
  const [me, setMe] = useState<Me | null>(null);
  const [projects, setProjects] = useState<ProjectView[]>([]);
  const [priceBook, setPriceBook] = useState<PriceBookItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("both");
  const [screen, setScreen] = useState<Screen>({ name: "projects" });
  const brand = filter === "both" ? "#2f3b33" : COMPANIES[filter].color;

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
    return <View style={styles.center}><ActivityIndicator size="large" color="#225238" /></View>;
  }
  if (mode === "signedOut") return <SignIn onPreview={startSample} />;

  const project = "id" in screen ? projects.find((p) => p.id === screen.id) : undefined;

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      <View style={[styles.header, { backgroundColor: brand }]}>
        <View style={styles.headerTop}>
          <Text style={styles.appName}>FiveStarCapital</Text>
          <Pressable onPress={() => (mode === "sample" ? setMode("signedOut") : supabase.auth.signOut())}>
            <Text style={styles.signOut}>{me ? `${me.name} · Sign out` : "Sign in"}</Text>
          </Pressable>
        </View>
        <View style={styles.switcher}>
          {(["both", "fivestar", "capital"] as Filter[]).map((f) => (
            <Pressable key={f} onPress={() => { setFilter(f); setScreen({ name: "projects" }); }}
              style={[styles.switchBtn, filter === f && styles.switchBtnOn]}>
              <Text style={[styles.switchText, filter === f && { color: brand }]}>
                {f === "both" ? "Both" : COMPANIES[f].name.split(" ")[0]}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
      {mode === "sample" && (
        <View style={styles.sampleBanner}>
          <Text style={styles.sampleText}>Preview with SAMPLE data. Sign in to see the live database.</Text>
        </View>
      )}
      <ScrollView contentContainerStyle={styles.body}>
        {error && <Text style={[styles.badge, styles.warn]}>Couldn't load data: {error}</Text>}
        {screen.name === "projects" && (
          <ProjectList projects={projects} filter={filter} onOpen={(id) => setScreen({ name: "project", id })}
            onRefresh={mode === "live" ? loadLive : undefined} />
        )}
        {screen.name === "project" && project && (
          <ProjectDetail project={project} onBack={() => setScreen({ name: "projects" })}
            onNewCO={() => setScreen({ name: "changeOrder", id: project.id })} />
        )}
        {screen.name === "changeOrder" && project && (
          <ChangeOrderBuilder project={project} priceBook={priceBook} onBack={() => setScreen({ name: "project", id: project.id })} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function ProjectList({ projects, filter, onOpen, onRefresh }:
  { projects: ProjectView[]; filter: Filter; onOpen: (id: string) => void; onRefresh?: () => void }) {
  const list = projects.filter((p) => filter === "both" || p.company === filter);
  return (
    <View>
      <View style={styles.headerTop}>
        <Text style={styles.h1}>Projects</Text>
        {onRefresh && <Pressable onPress={onRefresh}><Text style={styles.link}>Refresh</Text></Pressable>}
      </View>
      {list.length === 0 && <Text style={styles.muted}>No projects you can see yet.</Text>}
      {list.map((p) => {
        const c = COMPANIES[p.company];
        const t = totals(p.lines);
        return (
          <Pressable key={p.id} onPress={() => onOpen(p.id)} style={styles.card}>
            <View style={[styles.companyTag, { backgroundColor: c.color }]}>
              <Text style={styles.companyTagText}>{c.name}</Text>
            </View>
            <Text style={styles.cardTitle}>{p.client} · {p.name}</Text>
            <Text style={styles.muted}>{p.city} · {p.status}</Text>
            <Text style={styles.muted}>Sales: {p.salesperson} · PM: {p.pm}</Text>
            <Text style={styles.cardMoney}>{formatUSD(t.price)} · cost {pct(t.costPct)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function ProjectDetail({ project, onBack, onNewCO }: { project: ProjectView; onBack: () => void; onNewCO: () => void }) {
  const c = COMPANIES[project.company];
  const signedCOs = project.changeOrders.filter((co) => co.signed);
  const subName = Object.fromEntries(project.subs.map((s) => [s.id, s.name]));

  const ledger = projectLedger(
    {
      original: totals(project.lines).price,
      approvedChangeOrders: signedCOs.map((co) => co.price),
      payments: project.payments,
    },
    Object.fromEntries(project.subs.map((s) => [s.id, {
      original: s.total,
      approvedChangeOrders: s.changeOrderCost ? [s.changeOrderCost] : [],
      payments: s.paid ? [s.paid] : [],
    }])),
  );

  return (
    <View>
      <Pressable onPress={onBack}><Text style={styles.link}>‹ All projects</Text></Pressable>
      <Text style={styles.h1}>{project.client} · {project.name}</Text>
      <Text style={styles.muted}>{c.name} · CSLB #{c.license} · {project.status}</Text>

      <Text style={styles.h2}>Project ledger</Text>
      <LedgerCard name="Client" row={ledger.client} />
      {Object.entries(ledger.subs).map(([id, r]) => (
        <LedgerCard key={id} name={subName[id] ?? id} row={r} />
      ))}
      <Text style={styles.muted}>Gross profit {formatUSD(ledger.grossProfit)} · job cost {pct(ledger.costPct)}</Text>

      <Text style={styles.h2}>Sub contracts (built from the sold quote, at cost)</Text>
      {project.subs.length === 0 && <Text style={styles.muted}>No subs assigned yet. Assign subs to build contracts automatically.</Text>}
      {project.subs.map((sc) => (
        <View key={sc.id} style={styles.card}>
          <Text style={styles.cardTitle}>{sc.name}: {formatUSD(sc.total)}</Text>
          {sc.lines.map((l, i) => (
            <Text key={l.id || i} style={styles.muted}>{l.description}: {l.quantity} {l.unit} × {formatUSD(l.unitCost)}</Text>
          ))}
          <Text style={styles.muted}>Paid at: {sc.milestones.map((m) => `${m.name} ${formatUSD(m.amount)}`).join(", ")}</Text>
          <Text style={[styles.badge, sc.signed ? styles.good : styles.warn]}>
            {sc.signed ? "Signed" : "Not signed: payments on hold"}
          </Text>
        </View>
      ))}

      <Text style={styles.h2}>Change orders</Text>
      {project.changeOrders.map((co) => (
        <Text key={co.title} style={styles.muted}>{co.title}: {formatUSD(co.price)} {co.signed ? "(signed)" : "(pending)"}</Text>
      ))}
      <Pressable style={[styles.button, { backgroundColor: c.color }]} onPress={onNewCO}>
        <Text style={styles.buttonText}>+ New change order</Text>
      </Pressable>
    </View>
  );
}

function ChangeOrderBuilder({ project, priceBook, onBack }: { project: ProjectView; priceBook: PriceBookItem[]; onBack: () => void }) {
  const c = COMPANIES[project.company];
  const PRICE_BOOK = priceBook;
  const [lines, setLines] = useState<PricedLine[]>([]);
  const [itemId, setItemId] = useState(PRICE_BOOK[0]?.id ?? "");
  const [qty, setQty] = useState("1");
  const [price, setPrice] = useState<string>("");
  const [internal, setInternal] = useState(false);

  const addLine = (sign: 1 | -1) => {
    const item = PRICE_BOOK.find((i) => i.id === itemId);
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
      <Pressable onPress={onBack}><Text style={styles.link}>‹ Back to project</Text></Pressable>
      <Text style={styles.h1}>New change order</Text>
      <Text style={styles.muted}>{project.client} · {project.name}</Text>

      <View style={styles.row}>
        <Pressable onPress={() => setInternal(false)} style={[styles.chip, !internal && { backgroundColor: c.color }]}>
          <Text style={[styles.chipText, !internal && styles.chipTextOn]}>Billed to client</Text>
        </Pressable>
        <Pressable onPress={() => setInternal(true)} style={[styles.chip, internal && { backgroundColor: c.color }]}>
          <Text style={[styles.chipText, internal && styles.chipTextOn]}>Absorbed internally</Text>
        </Pressable>
      </View>

      <Text style={styles.h2}>Add from price book</Text>
      <View style={styles.rowWrap}>
        {PRICE_BOOK.map((i) => (
          <Pressable key={i.id} onPress={() => setItemId(i.id)} style={[styles.chip, itemId === i.id && { backgroundColor: c.color }]}>
            <Text style={[styles.chipText, itemId === i.id && styles.chipTextOn]}>{i.name}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.row}>
        <TextInput style={styles.input} value={qty} onChangeText={setQty} keyboardType="numeric" placeholder="Qty" />
        {!internal && (
          <TextInput style={styles.input} value={price} onChangeText={setPrice} keyboardType="numeric"
            placeholder={`Price/unit (${formatUSD(PRICE_BOOK.find((i) => i.id === itemId)?.unitPrice ?? 0)})`} />
        )}
      </View>
      <View style={styles.row}>
        <Pressable style={[styles.button, { backgroundColor: c.color }]} onPress={() => addLine(1)}><Text style={styles.buttonText}>Add</Text></Pressable>
        <Pressable style={[styles.button, styles.buttonGhost]} onPress={() => addLine(-1)}><Text style={[styles.buttonText, { color: c.color }]}>Deduct (credit)</Text></Pressable>
      </View>

      {lines.map((l) => (
        <Text key={l.id} style={styles.muted}>{l.quantity > 0 ? "+" : "−"} {Math.abs(l.quantity)} {l.unit} {l.description} · price {formatUSD(Math.round(l.quantity * l.unitPrice))} · cost {formatUSD(Math.round(l.quantity * l.unitCost))}</Text>
      ))}

      <View style={styles.summary}>
        <Text style={styles.summaryLine}>Client price: {formatUSD(t.price)}</Text>
        <Text style={styles.summaryLine}>Sub cost: {formatUSD(t.cost)} ({pct(t.costPct)} of price)</Text>
        <Text style={styles.summaryLine}>Profit: {formatUSD(t.profit)}</Text>
        <Text style={styles.summaryLine}>
          Commission: {commission.eligible
            ? `${formatUSD(commission.total)} (${formatUSD(commission.immediate)} now + ${formatUSD(commission.monthEndBonus)} month-end bonus)`
            : `none (${commission.reason})`}
        </Text>
        {hint && <Text style={[styles.badge, styles.info]}>Raise the price {formatUSD(hint.raisePriceBy)} to reach the {(hint.toRate * 100).toFixed(0)}% tier</Text>}
        {flags.flagged && <Text style={[styles.badge, styles.warn]}>Tim will be flagged to review: {flags.reasons.join("; ")}</Text>}
      </View>
    </View>
  );
}

type LedgerRowData = { original: number; changeOrders: number; revised: number; paid: number; balance: number };

function LedgerCard({ name, row }: { name: string; row: LedgerRowData }) {
  const cells: [string, number][] = [
    ["Contract", row.original], ["Change orders", row.changeOrders], ["Revised", row.revised],
    ["Paid", row.paid], ["Balance", row.balance],
  ];
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{name}</Text>
      <View style={styles.ledgerGrid}>
        {cells.map(([label, value]) => (
          <View key={label} style={styles.ledgerCell}>
            <Text style={styles.ledgerLabel}>{label}</Text>
            <Text style={[styles.ledgerValue, label === "Balance" && { fontWeight: "700" }]}>{formatUSD(value)}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#f5f6f4" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: "#f5f6f4" },
  headerTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  signOut: { color: "#fff", opacity: 0.9, fontSize: 13 },
  header: { paddingHorizontal: 16, paddingVertical: 14, gap: 10 },
  appName: { color: "#fff", fontSize: 20, fontWeight: "700" },
  switcher: { flexDirection: "row", gap: 8 },
  switchBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: "rgba(255,255,255,0.6)" },
  switchBtnOn: { backgroundColor: "#fff" },
  switchText: { color: "#fff", fontWeight: "600" },
  sampleBanner: { backgroundColor: "#fff4d6", padding: 8 },
  sampleText: { color: "#7a5a00", fontSize: 12, textAlign: "center" },
  body: { padding: 16, maxWidth: 900, width: "100%", alignSelf: "center" },
  h1: { fontSize: 22, fontWeight: "700", color: "#1d241f", marginBottom: 4 },
  h2: { fontSize: 16, fontWeight: "700", color: "#1d241f", marginTop: 20, marginBottom: 8 },
  muted: { color: "#5b645e", marginVertical: 2 },
  link: { color: "#225238", fontWeight: "600", marginBottom: 8 },
  card: { backgroundColor: "#fff", borderRadius: 10, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: "#e3e6e2" },
  cardTitle: { fontSize: 16, fontWeight: "600", color: "#1d241f", marginBottom: 2 },
  cardMoney: { marginTop: 6, fontWeight: "600", color: "#1d241f" },
  companyTag: { alignSelf: "flex-start", borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2, marginBottom: 6 },
  companyTagText: { color: "#fff", fontSize: 11, fontWeight: "700" },
  ledgerGrid: { flexDirection: "row", flexWrap: "wrap", marginTop: 6 },
  ledgerCell: { width: "33.33%", minWidth: 110, paddingVertical: 4 },
  ledgerLabel: { fontSize: 12, color: "#5b645e" },
  ledgerValue: { fontSize: 15, color: "#1d241f" },
  badge: { marginTop: 8, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, alignSelf: "flex-start", overflow: "hidden", fontSize: 13 },
  good: { backgroundColor: "#e3f3e6", color: "#1f6b33" },
  warn: { backgroundColor: "#fdecea", color: "#a1261b" },
  info: { backgroundColor: "#e7f0fb", color: "#1f4f8a" },
  row: { flexDirection: "row", gap: 8, marginVertical: 6 },
  rowWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, backgroundColor: "#e6e9e5" },
  chipText: { color: "#1d241f" },
  chipTextOn: { color: "#fff", fontWeight: "600" },
  input: { flex: 1, minWidth: 0, backgroundColor: "#fff", borderWidth: 1, borderColor: "#cfd5ce", borderRadius: 8, padding: 10 },
  button: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8, marginTop: 8, alignSelf: "flex-start" },
  buttonGhost: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#cfd5ce" },
  buttonText: { color: "#fff", fontWeight: "600" },
  summary: { backgroundColor: "#fff", borderRadius: 10, padding: 14, marginTop: 16, borderWidth: 1, borderColor: "#e3e6e2" },
  summaryLine: { fontSize: 15, color: "#1d241f", marginVertical: 2 },
});
