import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, SafeAreaView, ScrollView, Text, TextInput, useWindowDimensions, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { Fraunces_600SemiBold } from "@expo-google-fonts/fraunces/600SemiBold";
import { SpaceGrotesk_600SemiBold } from "@expo-google-fonts/space-grotesk/600SemiBold";
import { SpaceGrotesk_700Bold } from "@expo-google-fonts/space-grotesk/700Bold";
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
import { addTask, CO_STATUS_LABEL, createSignLink, startViewAs, stopViewAs, loadMe, loadPeople, loadPriceBook, loadProjects, loadSubcontractors, loadTasks, markChangeOrderReviewed,
  samplePriceBook, sampleProjects, saveChangeOrder, setTaskDone, type Me, type Person, type ProjectView, type SubOption, type TaskView } from "./src/data";
import { Home } from "./src/Home";
import { NewProject } from "./src/NewProject";
import { QuoteBuilder } from "./src/QuoteBuilder";
import { SignPage } from "./src/SignPage";
import { PortalPage, PortalShare } from "./src/Portal";
import { ProjectField, type FieldTab } from "./src/ProjectField";
import { DesignTab, PayoutsPage, ProjectMoneyTab } from "./src/Money";
import { PriceBookPage, SubsPage, TeamPage } from "./src/Admin";
import { LeadsPage } from "./src/Leads";
import { ViewAsBanner, ViewAsPicker } from "./src/ViewAs";
import { PhotosTab } from "./src/Photos";
import { CostPanel, ReportsPage } from "./src/Reports";
import { HQPage, MyCommissionsPage, SalesPage } from "./src/HQ";
import { ChangeOrdersPage } from "./src/ChangeOrders";
import { BellLedgerPage, loadMyBellLedgers } from "./src/BellLedger";
import { RequestPage } from "./src/RequestPage";
import { Platform } from "react-native";
import { supabase } from "./src/supabase";
import { SignIn } from "./src/SignIn";
import { makeTheme, ThemeContext, useTheme } from "./src/theme";
import { makeStyles, type S } from "./src/styles";

type Screen = { name: "home" } | { name: "hq" } | { name: "sales" } | { name: "commissions" } | { name: "bell" } | { name: "changeOrders" } | { name: "schedule" } | { name: "clients" } | { name: "tasks" } | { name: "invoices" } | { name: "reports" } | { name: "leads" } | { name: "payouts" } | { name: "priceBook" } | { name: "subs" } | { name: "team" } | { name: "more" } | { name: "projects" } | { name: "newProject" } | { name: "project"; id: string } | { name: "changeOrder"; id: string } | { name: "quote"; id: string };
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

const path = Platform.OS === "web" && typeof window !== "undefined" ? window.location.pathname : "";
const signToken = path.match(/^\/sign\/([0-9a-f-]{36})$/i)?.[1];
const portalToken = path.match(/^\/portal\/([0-9a-f-]{36})$/i)?.[1];
const requestCompany = path.match(/^\/request\/(fivestar|capital)\/?$/i)?.[1]?.toLowerCase();

export default function Root() {
  // Brand typefaces (FiveSTAR: Fraunces; Capital: Space Grotesk). Screens render right away with system fonts until they load.
  useFonts({ Fraunces_600SemiBold, SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold });
  if (signToken) return <SignPage token={signToken} />;
  if (portalToken) return <PortalPage token={portalToken} />;
  if (requestCompany) return <RequestPage company={requestCompany} />;
  return <App />;
}

function App() {
  const [mode, setMode] = useState<Mode>("loading");
  const [me, setMe] = useState<Me | null>(null);
  const [projects, setProjects] = useState<ProjectView[]>([]);
  const [priceBook, setPriceBook] = useState<PriceBookItem[]>([]);
  const [subOptions, setSubOptions] = useState<SubOption[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [tasks, setTasks] = useState<TaskView[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [company, setCompany] = useState<CompanySlug>("fivestar");
  const [dark, setDark] = useState(false);
  const [screen, setScreen] = useState<Screen>({ name: "home" });
  const [setupOpen, setSetupOpen] = useState(false);
  const [bellPeople, setBellPeople] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => { if (mode !== "live" || !me?.id) { setBellPeople([]); return; } loadMyBellLedgers().then(setBellPeople).catch(() => setBellPeople([])); }, [mode, me?.id]);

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
      const [p, pb, so, tk, pe] = await Promise.all([loadProjects(), loadPriceBook(), loadSubcontractors(), loadTasks(), loadPeople()]);
      setProjects(p);
      setPriceBook(pb);
      setSubOptions(so);
      setTasks(tk);
      setPeople(pe);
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
    setTasks([
      { id: "t1", title: "Set job walk date with SAMPLE Bob Client", dueDate: new Date().toISOString().slice(0, 10), status: "open", source: "manual", assigneeId: "", assignee: "You" },
      { id: "t2", title: "Follow up: DSS Landscape hasn't signed", dueDate: "2026-11-28", status: "open", source: "sub_unsigned", projectId: "p1", assigneeId: "", assignee: "You" },
    ]);
    setPeople([]);
    setMe(null);
    setMode("sample");
  };

  if (mode === "loading") {
    return <View style={s.center}><ActivityIndicator size="large" color={theme.primary} /></View>;
  }
  if (mode === "signedOut") return <SignIn onPreview={startSample} />;

  const project = "id" in screen ? projects.find((p) => p.id === screen.id) : undefined;
  const switchCompany = (c: CompanySlug) => { setCompany(c); setScreen(["home", "hq", "sales", "commissions", "bell", "changeOrders", "schedule", "clients", "tasks", "invoices", "reports", "leads", "payouts", "subs", "priceBook", "team", "more"].includes(screen.name) ? screen : { name: "projects" }); setToast(null); };

  const NAV: Record<string, Screen["name"]> = { Home: "home", HQ: "hq", Sales: "sales", "My commissions": "commissions", "Bell Landscape": "bell", "Change orders": "changeOrders", Schedule: "schedule", Clients: "clients", Tasks: "tasks", "Invoices & payments": "invoices", Reports: "reports", Leads: "leads", Projects: "projects", Payouts: "payouts", Subcontractors: "subs", "Price book": "priceBook", Team: "team", More: "more" };
  const topLevel = ["home", "hq", "sales", "commissions", "bell", "changeOrders", "schedule", "clients", "tasks", "invoices", "reports", "leads", "payouts", "subs", "priceBook", "team", "more"];
  const go = (label: string) => setScreen({ name: NAV[label] ?? "projects" } as Screen);
  const isActive = (label: string) => (label === "Projects" ? !topLevel.includes(screen.name)
    : label === "More" ? ["more", "hq", "sales", "commissions", "bell", "changeOrders", "schedule", "clients", "invoices", "subs", "priceBook", "team", "leads", "reports"].includes(screen.name) : screen.name === NAV[label]);
  const isAdminUser = mode === "live" && !!me?.roles.includes("admin");
  const seesHq = mode === "live" && !!me?.roles.some((r) => ["admin", "owner_overview", "office_support"].includes(r));
  const canViewAs = mode === "live" && (!!me?.viewingAs || isAdminUser);
  const myRoles = mode === "live" ? me?.roles ?? [] : ["admin"];
  const officeUser = myRoles.some((r) => ["admin", "office_support", "receptionist", "owner_overview"].includes(r));
  const pmUser = myRoles.includes("pm");
  const salesUser = myRoles.includes("salesperson");
  // Grouped menu. HQ and Change orders are reached from Home cards and the Projects page.
  const menu: { title?: string; items: string[]; collapsible?: boolean }[] = [
    { items: ["Home"] },
    { title: "Work", items: ["Leads", "Clients", "Projects", "Schedule", "Tasks"] },
    { title: "Money", items: [...(officeUser || pmUser ? ["Invoices & payments", "Payouts"] : []), "My commissions", ...(bellPeople.length ? ["Bell Landscape"] : [])] },
    { title: "Numbers", items: [...(salesUser || officeUser ? ["Sales"] : []), "Reports"] },
    { title: "Setup", collapsible: true, items: ["Subcontractors", "Price book", ...(isAdminUser || mode === "sample" ? ["Team"] : [])] },
  ];
  const viewAs = async (pid: string, name: string) => {
    setPicking(false);
    try { await startViewAs(pid); await loadLive(); setScreen({ name: "home" }); setToast(`Now viewing as ${name}`); } catch (e: any) { setError(e?.message ?? String(e)); }
  };
  const stopViewing = async () => {
    try { await stopViewAs(); await loadLive(); setScreen({ name: "home" }); setToast("Back to your own view"); } catch (e: any) { setError(e?.message ?? String(e)); }
  };
  const viewAsUi = (
    <>
      {me?.viewingAs && <ViewAsBanner s={s} name={me.name} onStop={stopViewing} />}
    </>
  );
  const newProject = () => (mode === "live" ? setScreen({ name: "newProject" }) : setToast("Sign in to create projects. The sample preview doesn't save."));
  const signOut = () => (mode === "sample" ? setMode("signedOut") : supabase.auth.signOut());
  const content = (
    <>
      {error && <Text style={[s.badge, s.warn]}>Couldn't load data: {error}</Text>}
      {picking && <ViewAsPicker s={s} people={people} onClose={() => setPicking(false)} onPick={(p) => viewAs(p.id, p.name)} />}
      {toast && <Pressable onPress={() => setToast(null)}><Text style={[s.badge, s.good, { marginBottom: 12 }]}>✓ {toast}</Text></Pressable>}
      {screen.name === "home" && (
        <Home s={s} wide={wide} me={me} company={company} live={mode === "live"} onGo={go} projects={projects.filter((p) => p.company === company)} tasks={tasks} people={people}
          canEdit={mode === "live"} onOpenProject={(id) => setScreen({ name: "project", id })}
          onAddTask={async (t) => { await addTask(t); setTasks(await loadTasks()); }}
          onToggleTask={async (id, done) => { setTasks(tasks.map((x) => (x.id === id ? { ...x, status: done ? "done" : "open" } : x))); await setTaskDone(id, done); setTasks(await loadTasks()); }}
          onReviewCO={async (id) => { await markChangeOrderReviewed(id); await loadLive(); setToast("Change order marked reviewed"); }} />
      )}
      {screen.name === "hq" && <HQPage s={s} company={company} wide={wide} people={people} onOpenProject={(id) => setScreen({ name: "project", id })} />}
      {screen.name === "sales" && (mode === "live" ? <SalesPage s={s} company={company} wide={wide} onOpenProject={(id) => setScreen({ name: "project", id })} /> : <Text style={[s.badge, s.notice]}>Sample preview: sign in to see sales.</Text>)}
      {screen.name === "bell" && bellPeople.length > 0 && <BellLedgerPage s={s} people={bellPeople} />}
      {screen.name === "commissions" && (mode === "live" ? <MyCommissionsPage s={s} company={company} /> : <Text style={[s.badge, s.notice]}>Sample preview: sign in to see your commissions.</Text>)}
      {screen.name === "reports" && <ReportsPage s={s} company={company} canEdit={mode === "live"} isAdmin={isAdminUser} onOpenProject={(id) => setScreen({ name: "project", id })} />}
      {screen.name === "leads" && <LeadsPage s={s} company={company} canEdit={mode === "live"} wide={wide}
        onOpenProject={async (id) => { await loadLive(); setScreen({ name: "project", id }); }} />}
      {["schedule", "clients", "tasks", "invoices"].includes(screen.name) && <Text style={[s.badge, s.notice]}>This page is being built right now.</Text>}
      {screen.name === "changeOrders" && <ChangeOrdersPage s={s} wide={wide} projects={projects.filter((p) => p.company === company)} onOpenProject={(id) => setScreen({ name: "project", id })} />}
      {screen.name === "priceBook" && <PriceBookPage s={s} canEdit={mode === "live"} isAdmin={isAdminUser} />}
      {screen.name === "subs" && <SubsPage s={s} canEdit={mode === "live"} isAdmin={isAdminUser} />}
      {screen.name === "team" && <TeamPage s={s} canEdit={mode === "live"} isAdmin={isAdminUser} selfId={me?.id} company={company} />}
      {screen.name === "more" && (
        <View>
          <Text style={s.title}>More</Text>
          {menu.filter((sec) => sec.title).map((sec) => {
            const items = sec.items.filter((l) => !["Projects", "Tasks"].includes(l));
            return items.length ? (
              <View key={sec.title}>
                <Text style={[s.eyebrow, { marginTop: 14 }]}>{sec.title}</Text>
                <View style={[s.card, { paddingVertical: 4 }]}>
                  {items.map((l, i) => (
                    <Pressable key={l} onPress={() => go(l)} style={[s.titleRow, { paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderColor: theme.border }]}><Text style={s.body1}>{l}</Text><Text style={s.muted}>›</Text></Pressable>
                  ))}
                </View>
              </View>
            ) : null;
          })}
          {canViewAs && (
            <Pressable onPress={() => (me?.viewingAs ? stopViewing() : setPicking(true))} style={[s.card, s.titleRow]}>
              <Text style={s.cardTitle}>{me?.viewingAs ? "Stop viewing as" : "View as…"}</Text><Text style={s.muted}>◎</Text>
            </Pressable>
          )}
          <Pressable onPress={() => setDark(!dark)} style={[s.card, s.titleRow]}><Text style={s.cardTitle}>{dark ? "Light mode" : "Dark mode"}</Text><Text style={s.muted}>{dark ? "☀" : "☾"}</Text></Pressable>
        </View>
      )}
      {screen.name === "payouts" && (
        <PayoutsPage s={s} me={mode === "live" ? me : null} company={company} people={people} projects={projects.filter((p) => p.company === company)} />
      )}
      {screen.name === "projects" && (wide
        ? <ProjectTable projects={projects.filter((p) => p.company === company)} s={s} onNew={newProject}
            onOpen={(id) => setScreen({ name: "project", id })} onRefresh={mode === "live" ? loadLive : undefined} />
        : <ProjectList projects={projects.filter((p) => p.company === company)} s={s} onNew={newProject}
            onOpen={(id) => setScreen({ name: "project", id })} onRefresh={mode === "live" ? loadLive : undefined} />)}
      {screen.name === "newProject" && (
        <NewProject s={s} company={company} myId={me?.id} onCancel={() => setScreen({ name: "projects" })}
          onCreated={async (id) => { await loadLive(); setScreen({ name: "project", id }); setToast("Project created"); }} />
      )}
      {screen.name === "project" && project && (
        <ProjectDetail project={project} s={s} wide={wide} canEdit={mode === "live"} subs={subOptions} onChanged={loadLive} onBack={() => setScreen({ name: "projects" })}
          onNewCO={() => setScreen({ name: "changeOrder", id: project.id })} onQuote={() => setScreen({ name: "quote", id: project.id })} />
      )}
      {screen.name === "quote" && project && (
        <QuoteBuilder s={s} project={project} priceBook={priceBook} subs={subOptions} canSave={mode === "live"}
          onBack={() => setScreen({ name: "project", id: project.id })}
          onSold={async () => { await loadLive(); setScreen({ name: "project", id: project.id }); setToast("Marked sold: sub contracts sent, job walk task created"); }} />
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
            <ScrollView style={{ flexGrow: 0, flexShrink: 1 }}>
              {menu.map((sec, k) => {
                const open = !sec.collapsible || setupOpen || sec.items.some(isActive);
                return (
                  <View key={k} style={{ marginTop: sec.title ? 14 : 0 }}>
                    {sec.title && (
                      <Pressable disabled={!sec.collapsible} onPress={() => setSetupOpen(!setupOpen)}>
                        <Text style={{ color: theme.onSidebarMuted, fontSize: 11, fontWeight: "700", paddingHorizontal: 12, paddingBottom: 4, textTransform: "uppercase", letterSpacing: 1 }}>{sec.title}{sec.collapsible ? (open ? "  ▾" : "  ▸") : ""}</Text>
                      </Pressable>
                    )}
                    {open && sec.items.map((label) => (
                      <Pressable key={label} onPress={() => go(label)} style={[s.navRow, isActive(label) && s.navRowOn]}>
                        <Text style={[s.navText, isActive(label) && s.navTextOn]}>{label}</Text>
                      </Pressable>
                    ))}
                  </View>
                );
              })}
            </ScrollView>
            <View style={{ flex: 1 }} />
            {canViewAs && (
              <Pressable onPress={() => (me?.viewingAs ? stopViewing() : setPicking(true))} style={s.navRow}>
                <Text style={s.navText}>{me?.viewingAs ? "◉  Stop viewing as" : "◎  View as…"}</Text>
              </Pressable>
            )}
            <Pressable onPress={() => setDark(!dark)} style={s.navRow} accessibilityLabel="Toggle dark mode">
              <Text style={s.navText}>{dark ? "☀  Light mode" : "☾  Dark mode"}</Text>
            </Pressable>
            <View style={s.userRow}>
              <View style={s.avatar}><Text style={s.avatarText}>{(me?.name ?? "S").slice(0, 1)}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={s.userName} numberOfLines={1}>{me?.name ?? "Sample preview"}</Text>
                <Pressable onPress={signOut}><Text style={s.link}>{me ? "Sign out" : "Sign in"}</Text></Pressable>
              </View>
            </View>
          </View>
          <View style={s.deskMain}>
            <View style={s.deskPanel}>
              {viewAsUi}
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
          {viewAsUi}
          {sampleBanner}
          <ScrollView contentContainerStyle={s.body}>{content}</ScrollView>
          <View style={s.bottomNav}>
            {(["Home", "Projects", "Tasks", "More"] as const).map((label) => (
              <Pressable key={label} onPress={() => go(label)}
                style={[s.bottomNavBtn, isActive(label) && s.bottomNavBtnOn]}>
                <Text style={[s.bottomNavText, isActive(label) && s.bottomNavTextOn]}>{label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </SafeAreaView>
    </ThemeContext.Provider>
  );
}


function ProjectList({ projects, s, onOpen, onRefresh, onNew }:
  { projects: ProjectView[]; s: S; onOpen: (id: string) => void; onRefresh?: () => void; onNew: () => void }) {
  return (
    <View>
      <View style={s.titleRow}>
        <Text style={s.title}>Projects</Text>
        <Pressable onPress={onNew} style={[s.button, { marginTop: 0, paddingVertical: 10 }]}><Text style={s.buttonText}>+ New</Text></Pressable>
      </View>
      {onRefresh && <Pressable onPress={onRefresh}><Text style={[s.link, { marginTop: 6 }]}>Refresh</Text></Pressable>}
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

function ProjectTable({ projects, s, onOpen, onRefresh, onNew }:
  { projects: ProjectView[]; s: S; onOpen: (id: string) => void; onRefresh?: () => void; onNew: () => void }) {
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
          <Pressable onPress={onNew} style={[s.button, { marginTop: 0 }]}><Text style={s.buttonText}>+ New project</Text></Pressable>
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

function ProjectDetail({ project, s, wide, canEdit, subs, onBack, onNewCO, onQuote, onChanged }: { project: ProjectView; s: S; wide: boolean; canEdit: boolean; subs: SubOption[]; onBack: () => void; onNewCO: () => void; onQuote: () => void; onChanged: () => void }) {
  const c = COMPANIES[project.company];
  const [tab, setTab] = useState<"overview" | "ledger" | "money" | "design" | "photos" | "subs" | "cos" | FieldTab>(wide ? "ledger" : "overview");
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
    ["ledger", "Ledger"], ["money", "Money"], ["design", "Design"], ["subs", `Subs ${project.subs.length}`], ["cos", wide ? `Change orders ${project.changeOrders.length}` : `COs ${project.changeOrders.length}`],
    ["schedule", "Schedule"], ["photos", "Photos"], ["field", "Field log"], ["punch", "Punch list"], ["permits", "Permits"], ["warranty", "Warranty"]];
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

  const tabButtons = tabs.map(([key, label]) => (
    <Pressable key={key} onPress={() => setTab(key)} style={[s.tab, activeTab === key && s.tabOn]}>
      <Text style={[s.tabText, activeTab === key && s.tabTextOn]}>{label}</Text>
    </Pressable>
  ));
  const tabBar = wide
    ? <View style={[s.tabs, { flexDirection: "row", flexWrap: "wrap" }]}>{tabButtons}</View>
    : <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs}>{tabButtons}</ScrollView>;

  const isField = ["schedule", "field", "punch", "permits", "warranty"].includes(activeTab);
  const tabContent = (
    <>
      {activeTab === "photos" && <PhotosTab s={s} projectId={project.id} canEdit={canEdit} isStaff={canEdit} />}
      {activeTab === "design" && <DesignTab s={s} project={project} canEdit={canEdit} company={project.company} />}
      {activeTab === "money" && <ProjectMoneyTab s={s} project={project} canEdit={canEdit} onChanged={onChanged} />}
      {isField && <ProjectField s={s} project={project} subs={subs} canEdit={canEdit} tab={activeTab as FieldTab} onNewCO={onNewCO} />}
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
      {activeTab === "ledger" && <CostPanel s={s} projectId={project.id} canEdit={canEdit} />}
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
              {!sc.signed && sc.contractId && <SignLink s={s} canEdit={canEdit} label="Get sub's signing link" make={() => createSignLink("sub_contract", sc.contractId!)} />}
            </View>
          ))}
        </View>
      )}
      {activeTab === "cos" && (
        <View style={{ marginTop: 4 }}>
          {project.changeOrders.length === 0 && <Text style={s.muted}>No change orders yet.</Text>}
          {project.changeOrders.map((co) => (
            <View key={co.title} style={s.card}>
            <View style={s.titleRow}>
              <Text style={s.body1}>{co.title}</Text>
              <View style={[s.row, { marginVertical: 0, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }]}>
                {co.flagged && <Text style={[s.badge, s.warn, { marginTop: 0 }]}>Flagged for review</Text>}
                <Text style={[s.badge, { marginTop: 0 }, co.signed ? s.good : co.status === "approved" ? s.info : s.notice]}>
                  {co.internal ? `Internal · cost ${whole(co.cost)}` : whole(co.price)} · {CO_STATUS_LABEL[co.status]}
                </Text>
              </View>
            </View>
            {!co.internal && (co.status === "approved" || co.status === "sent") && (
              <SignLink s={s} canEdit={canEdit} label="Get client's signing link" make={() => createSignLink("change_order", co.id)} />
            )}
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
          <View style={[s.row, { marginVertical: 0 }]}>
            <Pressable style={[s.button, s.buttonGhost, { marginTop: 0 }]} onPress={onQuote}>
              <Text style={s.buttonGhostText}>{project.rawStatus === "quoting" ? "Build quote" : "View quote"}</Text>
            </Pressable>
            <Pressable style={[s.button, { marginTop: 0 }]} onPress={onNewCO}><Text style={s.buttonText}>+ New change order</Text></Pressable>
          </View>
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
            <PortalShare s={s} projectId={project.id} canEdit={canEdit} />
            {canEdit && !["quoting", "complete", "warranty", "cancelled"].includes(project.rawStatus) && (
              <View style={{ marginTop: 14 }}>
                <Text style={s.statLabel}>Final walkthrough</Text>
                <SignLink s={s} canEdit={canEdit} label="Get client's completion sign-off link" make={() => createSignLink("completion", project.id)} />
              </View>
            )}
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
      <Pressable style={[s.button, s.buttonGhost]} onPress={onQuote}>
        <Text style={s.buttonGhostText}>{project.rawStatus === "quoting" ? "Build quote" : "View quote"}</Text>
      </Pressable>
      <PortalShare s={s} projectId={project.id} canEdit={canEdit} />
      {canEdit && !["quoting", "complete", "warranty", "cancelled"].includes(project.rawStatus) && (
        <SignLink s={s} canEdit={canEdit} label="Get client's completion sign-off link" make={() => createSignLink("completion", project.id)} />
      )}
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
  const [payEffect, setPayEffect] = useState("Due in full when this work is complete");
  const [schedEffect, setSchedEffect] = useState("No change to the completion date");
  const [origin, setOrigin] = useState<"client" | "sub" | "pm">("client");
  const [lines, setLines] = useState<BuilderLine[]>([]);
  const [itemId, setItemId] = useState(priceBook[0]?.id ?? "");
  const [qty, setQty] = useState("1");
  const [price, setPrice] = useState("");
  const [cost, setCost] = useState("");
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
    const unitCost = cost && Number(cost) >= 0 ? Math.round(Number(cost) * 100) : item.unitCost;
    setLines([...lines, { id: `${Date.now()}`, itemId: item.id, description: item.name, quantity: sign * q, unit: item.unit,
      unitCost, unitPrice: internal ? 0 : unitPrice, trade: item.trade, subId: defaultSub(item.trade) }]);
    setPrice(""); setCost("");
  };
  const setLineCost = (id: string, v: string) => {
    const n = Number(v.replace(/[$,\s]/g, ""));
    if (v.trim() === "" || !isFinite(n) || n < 0) return;
    setLines(lines.map((l) => (l.id === id ? { ...l, unitCost: Math.round(n * 100) } : l)));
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
        projectId: project.id, title, reason, paymentEffect: payEffect, scheduleEffect: schedEffect, type: internal ? "internal" : "client_billed", origin, approve,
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
      <Text style={[s.statLabel, { marginTop: 8 }]}>Effect on the payment schedule (required on the client's copy; nothing may be due before the work is done)</Text>
      <TextInput style={[s.input, { flex: 0 }]} value={payEffect} onChangeText={setPayEffect} placeholderTextColor={theme.textMuted} />
      <Text style={[s.statLabel, { marginTop: 8 }]}>Effect on the completion date</Text>
      <TextInput style={[s.input, { flex: 0 }]} value={schedEffect} onChangeText={setSchedEffect} placeholderTextColor={theme.textMuted} />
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
        <TextInput style={s.input} value={cost} onChangeText={setCost} keyboardType="numeric" placeholderTextColor={theme.textMuted}
          placeholder={`Sub cost/unit (${formatUSD(priceBook.find((i) => i.id === itemId)?.unitCost ?? 0)})`} />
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
          <View style={[s.row, { alignItems: "center" }]}>
            <Text style={s.statLabel}>Sub's agreed cost per {l.unit} ($)</Text>
            <TextInput style={[s.input, { maxWidth: 140, marginTop: 0 }]} keyboardType="numeric" defaultValue={String(l.unitCost / 100)}
              onChangeText={(v) => setLineCost(l.id, v)} placeholderTextColor={theme.textMuted} />
          </View>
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

function SignLink({ s, canEdit, label, make }: { s: S; canEdit: boolean; label: string; make: () => Promise<string> }) {
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const get = async () => {
    setProblem(null);
    try { setUrl(await make()); } catch (e: any) { setProblem(e?.message ?? String(e)); }
  };
  const copy = async () => {
    try { await (globalThis as any).navigator?.clipboard?.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ }
  };
  if (!canEdit) return <Text style={[s.statLabel, { marginTop: 8 }]}>Signing links work once you're signed in.</Text>;
  return (
    <View style={{ marginTop: 10 }}>
      {url ? (
        <View>
          <Text style={[s.statLabel, { marginBottom: 4 }]}>Text or email this link. It works for 30 days, no login needed:</Text>
          <Text selectable style={[s.prop, { fontSize: 12 }]}>{url}</Text>
          <View style={[s.row, { marginVertical: 4 }]}>
            <Pressable onPress={copy}><Text style={s.link}>{copied ? "Copied ✓" : "Copy link"}</Text></Pressable>
            <Pressable onPress={() => (globalThis as any).open?.(url, "_blank")}><Text style={[s.link, { marginLeft: 16 }]}>Open</Text></Pressable>
            <Pressable onPress={() => setUrl(url.includes("?lang=es") ? url.replace("?lang=es", "") : `${url}?lang=es`)}>
              <Text style={[s.link, { marginLeft: 16 }]}>{url.includes("?lang=es") ? "English link" : "Spanish link (Español)"}</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <Pressable onPress={get}><Text style={s.link}>{label}</Text></Pressable>
      )}
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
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

