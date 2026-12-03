// Home = each person's dashboard, built from cards. Everyone starts from their role's default card list
// (set by admins: owner, office, PM, salesperson, designer) and can add, remove and reorder cards.
// The old HQ dashboard, Sales page and payouts pieces live here as cards; their full pages stay one tap away.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ActivityIndicator, Linking, Pressable, Text, TextInput, View } from "react-native";
import { totals } from "@fsc/core";
import type { S } from "./styles";
import { useTheme } from "./theme";
import type { Me, Person, ProjectView, TaskView } from "./data";
import type { CompanySlug } from "./sampleData";
import { supabase } from "./supabase";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./config";
import { companyIdFor, loadPayouts, type PayoutView } from "./moneyData";
import { MyDesignOffersList } from "./DesignOffers";
import {
  FLAGS, loadCallList, loadHqJobs, loadHqSummary, loadMyPayouts, loadSalesReport, loadStaleDrafts, markCalled,
  type CallItem, type Draft, type HqJob, type HqSummary, type MyPayout, type SalesRow,
} from "./hqData";

const whole = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const today = () => new Date().toISOString().slice(0, 10);
const monthStart = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`; };
const fmtDate = (d?: string) => (d ? new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "No date");

interface Props {
  s: S;
  wide: boolean;
  me: Me | null;
  company: CompanySlug;
  live: boolean;            // signed in (false = sample preview)
  projects: ProjectView[]; // already filtered to the current company
  tasks: TaskView[];
  people: Person[];
  canEdit: boolean;
  onOpenProject: (id: string) => void;
  onGo: (menuLabel: string) => void;
  onAddTask: (t: { title: string; assigneeId: string; dueDate?: string; projectId?: string }) => Promise<void>;
  onToggleTask: (id: string, done: boolean) => Promise<void>;
  onReviewCO: (id: string) => Promise<void>;
}

type RoleKey = "owner" | "office" | "pm" | "salesperson" | "designer" | "default";
const ROLE_LABEL: Record<RoleKey, string> = { owner: "Owner", office: "Office", pm: "Project managers", salesperson: "Salespeople", designer: "Designers", default: "Everyone else" };
const FALLBACK: Record<RoleKey, string[]> = {
  owner: ["company_numbers", "job_flags", "waiting", "my_tasks", "sales_team", "co_review"],
  office: ["company_numbers", "payouts_waiting", "waiting", "my_tasks", "invoices_due", "job_flags"],
  pm: ["balance", "waiting", "my_tasks", "my_jobs", "co_review", "payouts_waiting", "my_commissions"],
  salesperson: ["my_sales", "call_list", "my_tasks", "stale_drafts", "my_jobs", "my_commissions"],
  designer: ["design_offers", "my_tasks", "my_jobs", "my_commissions"],
  default: ["waiting", "my_tasks", "my_jobs"],
};

interface Ctx extends Props { roles: string[]; office: boolean; numbers: boolean; myId?: string; companyId: string | null }
interface CardDef { title: string; about: string; half?: boolean; can: (c: Ctx) => boolean; render: (c: Ctx) => ReactNode }

const isSales = (c: Ctx) => c.roles.includes("salesperson");
const isPm = (c: Ctx) => c.roles.includes("pm");
const CARDS: Record<string, CardDef> = {
  company_numbers: { title: "Company numbers", about: "Open contract, sold and collected this month, receivable, owed to subs (the HQ tiles)", can: (c) => c.numbers, render: (c) => <CompanyNumbers c={c} /> },
  job_flags: { title: "Jobs needing attention", about: "HQ job flags: cost over 60%, unsigned subs, no job walk, needs update…", can: (c) => c.numbers, render: (c) => <JobFlags c={c} /> },
  invoices_due: { title: "Money coming in", about: "Receivable, past-due invoices, work done but not invoiced, collected this week", half: true, can: (c) => c.numbers, render: (c) => <InvoicesDue c={c} /> },
  sales_team: { title: "Sales this month", about: "Each salesperson's sales against their goal", can: (c) => c.numbers, render: (c) => <SalesCard c={c} team /> },
  my_sales: { title: "My sales this month", about: "What you've sold, quoted and have open, against your goal", half: true, can: (c) => isSales(c) || c.numbers, render: (c) => <SalesCard c={c} /> },
  call_list: { title: "Call list", about: "Open quotes to follow up, going-cold quotes and designs with no build quote", can: (c) => isSales(c) || c.office, render: (c) => <CallList c={c} /> },
  stale_drafts: { title: "Drafts waiting", about: "Quotes started but not sent", half: true, can: (c) => isSales(c) || c.office, render: (c) => <Drafts c={c} /> },
  balance: { title: "Balance due", about: "What clients still owe on your active jobs", half: true, can: () => true, render: (c) => <Balance c={c} /> },
  waiting: { title: "Waiting on me", about: "Draft change orders, flagged change orders to review, unsigned sub contracts", half: true, can: () => true, render: (c) => <Waiting c={c} /> },
  my_tasks: { title: "My tasks", about: "Your open tasks, with add and tick off", half: true, can: () => true, render: (c) => <MyTasks c={c} /> },
  my_jobs: { title: "My jobs", about: "Your active jobs (everyone's for the office)", half: true, can: () => true, render: (c) => <MyJobs c={c} /> },
  co_review: { title: "Change orders", about: "Open change orders and ones flagged for owner review", half: true, can: (c) => isPm(c) || c.office, render: (c) => <CoReview c={c} /> },
  payouts_waiting: { title: "Payouts to okay", about: "Payouts waiting on you (PM okay or office approval)", half: true, can: (c) => isPm(c) || c.office, render: (c) => <PayoutsWaiting c={c} /> },
  my_commissions: { title: "My commissions", about: "Earned and not paid yet, and paid this month", half: true, can: (c) => c.roles.some((r) => ["salesperson", "pm", "designer"].includes(r)), render: (c) => <MyCommissions c={c} /> },
  design_offers: { title: "Design jobs offered to me", about: "Design jobs sales has offered you, with Accept / Decline (Tim is told automatically)", half: true, can: (c) => c.live && c.roles.includes("designer"), render: (c) => <MyDesignOffersList s={c.s} /> },
  calendar_feed: { title: "My calendar in Zoho", about: "Private link to subscribe to your schedule in Zoho, iPhone or Google", half: true, can: (c) => c.live, render: (c) => <CalendarFeed s={c.s} /> },
};

export function Home(props: Props) {
  const { s, wide, me, live, canEdit } = props;
  const theme = useTheme();
  const roles = me?.roles ?? ["admin"];
  const office = roles.some((r) => ["admin", "office_support", "receptionist", "owner_overview"].includes(r));
  const numbers = live && roles.some((r) => ["admin", "owner_overview", "office_support"].includes(r));
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [roleKey, setRoleKey] = useState<RoleKey>("default");
  const [cards, setCards] = useState<string[] | null>(null);
  const [custom, setCustom] = useState(false);
  const [editing, setEditing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => { if (live) companyIdFor(props.company).then(setCompanyId).catch(() => setCompanyId(null)); }, [props.company, live]);
  useEffect(() => {
    if (!live) { setRoleKey("owner"); setCards(["balance", "waiting", "my_tasks", "my_jobs", "co_review"]); return; }
    supabase.rpc("my_dashboard").then(({ data, error }) => {
      const row = Array.isArray(data) ? data[0] : data;
      if (error || !row) { setCards(FALLBACK.default); return; }
      setRoleKey(row.role_key); setCards(row.cards); setCustom(!!row.custom);
    });
  }, [live, me?.id]);

  const ctx: Ctx = { ...props, roles, office, numbers, myId: me?.id, companyId };
  const usable = (id: string) => !!CARDS[id] && CARDS[id].can(ctx);
  const shown = (cards ?? []).filter(usable);
  const save = async (next: string[] | null) => {
    setMsg(null);
    if (!live) { setCards(next ?? FALLBACK.owner); return; }
    const { error } = await supabase.rpc("save_my_dashboard", { p_cards: next });
    if (error) return setMsg(error.message);
    if (next === null) { const { data } = await supabase.rpc("my_dashboard"); const row = Array.isArray(data) ? data[0] : data; setCards(row?.cards ?? FALLBACK[roleKey]); setCustom(false); }
    else { setCards(next); setCustom(true); }
  };
  const move = (id: string, d: -1 | 1) => { const a = [...shown]; const i = a.indexOf(id); const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; save(a); };

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const firstName = me?.name ? `, ${me.name.split(" ")[0]}` : "";

  return (
    <View>
      <View style={s.titleRow}>
        <View style={{ flex: 1 }}>
          <Text style={s.eyebrow}>{new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</Text>
          <Text style={s.title}>{greeting}{firstName}</Text>
        </View>
        <Pressable onPress={() => setEditing(!editing)} style={[s.button, editing ? undefined : s.buttonGhost, { marginTop: 0 }]}>
          <Text style={editing ? s.buttonText : s.buttonGhostText}>{editing ? "Done" : "Customize"}</Text>
        </Pressable>
      </View>
      {msg && <Text style={[s.badge, s.warn]}>{msg}</Text>}
      {editing && <Customize s={s} ctx={ctx} shown={shown} usable={usable} roleKey={roleKey} custom={custom} live={live}
        isAdmin={roles.includes("admin")} onSave={save} onMsg={setMsg} />}
      {!cards ? <ActivityIndicator color={theme.primary} /> : (
        <View style={wide ? { flexDirection: "row", flexWrap: "wrap", gap: 20, alignItems: "flex-start", marginTop: 16 } : undefined}>
          {shown.map((id) => {
            const def = CARDS[id];
            return (
              <View key={id} style={wide ? { width: def.half ? "48.5%" : "100%" } : { marginBottom: 8 }}>
                <View style={[s.titleRow, { marginTop: wide ? 0 : 12, marginBottom: 8 }]}>
                  <Text style={[s.h2, { marginTop: 0, marginBottom: 0 }]}>{def.title}</Text>
                  {editing && (
                    <View style={[s.row, { marginVertical: 0, gap: 12 }]}>
                      <Pressable onPress={() => move(id, -1)}><Text style={s.link}>↑</Text></Pressable>
                      <Pressable onPress={() => move(id, 1)}><Text style={s.link}>↓</Text></Pressable>
                      <Pressable onPress={() => save(shown.filter((x) => x !== id))}><Text style={s.link}>Remove</Text></Pressable>
                    </View>
                  )}
                </View>
                {def.render(ctx)}
              </View>
            );
          })}
          {shown.length === 0 && <Text style={s.muted}>No cards yet. Tap Customize to add some.</Text>}
        </View>
      )}
      {!canEdit && <Text style={[s.badge, s.notice, { marginTop: 16 }]}>Sample preview: nothing saves until you sign in.</Text>}
    </View>
  );
}

function Customize({ s, ctx, shown, usable, roleKey, custom, live, isAdmin, onSave, onMsg }:
  { s: S; ctx: Ctx; shown: string[]; usable: (id: string) => boolean; roleKey: RoleKey; custom: boolean; live: boolean; isAdmin: boolean;
    onSave: (next: string[] | null) => Promise<void>; onMsg: (m: string | null) => void }) {
  const [forRole, setForRole] = useState<RoleKey>(roleKey);
  const available = Object.keys(CARDS).filter((id) => usable(id) && !shown.includes(id));
  return (
    <View style={[s.card, { marginBottom: 20 }]}>
      <Text style={s.cardTitle}>Add a card</Text>
      {available.length === 0 && <Text style={s.muted}>Every card you can use is already on your dashboard.</Text>}
      {available.map((id) => (
        <Pressable key={id} onPress={() => onSave([...shown, id])} style={[s.titleRow, { paddingVertical: 8 }]}>
          <View style={{ flex: 1 }}><Text style={s.body1}>{CARDS[id].title}</Text><Text style={s.statLabel}>{CARDS[id].about}</Text></View>
          <Text style={s.link}>+ Add</Text>
        </Pressable>
      ))}
      <Text style={[s.statLabel, { marginTop: 12 }]}>
        {custom ? "This is your own layout." : `You're on the ${ROLE_LABEL[roleKey].toLowerCase()} default.`} Use ↑ ↓ and Remove on each card.
      </Text>
      {custom && live && <Pressable onPress={() => onSave(null)}><Text style={s.link}>Reset to the {ROLE_LABEL[roleKey].toLowerCase()} default</Text></Pressable>}
      {isAdmin && live && (
        <View style={{ marginTop: 14 }}>
          <Text style={s.cardTitle}>Role defaults (admins)</Text>
          <Text style={s.statLabel}>Make the cards above (in this order) the starting dashboard for a role. People who customized keep their own.</Text>
          <View style={[s.rowWrap, { marginTop: 8 }]}>
            {(Object.keys(ROLE_LABEL) as RoleKey[]).map((r) => (
              <Pressable key={r} onPress={() => setForRole(r)} style={[s.chip, forRole === r && s.chipOn]}><Text style={[s.chipText, forRole === r && s.chipTextOn]}>{ROLE_LABEL[r]}</Text></Pressable>
            ))}
          </View>
          <Pressable style={[s.button, s.buttonGhost, { alignSelf: "flex-start" }]} onPress={async () => {
            const { error } = await supabase.rpc("set_dashboard_default", { p_role: forRole, p_cards: shown });
            onMsg(error ? error.message : null); if (!error) onMsg(`Saved as the ${ROLE_LABEL[forRole].toLowerCase()} default`);
          }}><Text style={s.buttonGhostText}>Save my cards as the {ROLE_LABEL[forRole].toLowerCase()} default</Text></Pressable>
        </View>
      )}
    </View>
  );
}

// ----------------------------------------------------------------- shared helpers
function useLoad<T>(c: Ctx, f: (companyId: string) => Promise<T>, deps: unknown[] = []): [T | null, string | null, (v: T) => void] {
  const [v, setV] = useState<T | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (!c.live || !c.companyId) return; setV(null); f(c.companyId).then(setV).catch((e) => setErr(e?.message ?? String(e))); }, [c.companyId, c.live, ...deps]);
  return [v, err, setV];
}
function Wait({ c, err }: { c: Ctx; err: string | null }) {
  const theme = useTheme();
  if (!c.live) return <Text style={c.s.muted}>Sign in to see this.</Text>;
  return err ? <Text style={[c.s.badge, c.s.warn]}>{err}</Text> : <ActivityIndicator color={theme.primary} />;
}
function More({ c, label, to }: { c: Ctx; label: string; to: string }) {
  return <Pressable onPress={() => c.onGo(to)}><Text style={[c.s.link, { marginTop: 6 }]}>{label} ›</Text></Pressable>;
}
const activeJobs = (c: Ctx) => c.projects.filter((p) => (c.office ? !["complete", "cancelled", "quoting"].includes(p.rawStatus) : (p.pmId === c.myId || p.salespersonId === c.myId) && !["complete", "cancelled"].includes(p.rawStatus)));
const revised = (p: ProjectView) => totals(p.lines).price + p.changeOrders.filter((x) => x.signed).reduce((a, x) => a + x.price, 0);

// ----------------------------------------------------------------- cards
function CompanyNumbers({ c }: { c: Ctx }) {
  const [sum, err] = useLoad<HqSummary>(c, loadHqSummary);
  const s = c.s;
  if (!sum) return <Wait c={c} err={err} />;
  return (
    <View>
      <View style={[s.statRow, { flexWrap: "wrap", marginTop: 0 }]}>
        <View style={[s.hero, { flex: 1.2, minWidth: 200, marginBottom: 0 }]}>
          <Text style={s.heroLabel}>Open contract value</Text>
          <Text style={s.heroValue} numberOfLines={1} adjustsFontSizeToFit>{whole(sum.open_contract)}</Text>
          <Text style={s.heroSub}>{sum.open_jobs} open job{sum.open_jobs === 1 ? "" : "s"}{sum.on_hold ? ` · ${sum.on_hold} on hold` : ""}</Text>
        </View>
        <Tile s={s} label="Sold this month" value={whole(sum.sold_month)} sub={`${sum.new_jobs_7d} new in 7 days`} />
        <Tile s={s} label="Collected this month" value={whole(sum.collected_month)} sub={`${whole(sum.collected_7d)} in 7 days`} />
        <Tile s={s} label="Owed to subs" value={whole(sum.owed_subs)} sub={sum.sub_payments_overdue ? `${sum.sub_payments_overdue} past 7 days` : "none overdue"} warn={sum.sub_payments_overdue > 0} />
      </View>
      <More c={c} label="Full HQ and ops meeting" to="HQ" />
    </View>
  );
}

function JobFlags({ c }: { c: Ctx }) {
  const [jobs, err] = useLoad<HqJob[]>(c, loadHqJobs);
  const s = c.s;
  if (!jobs) return <Wait c={c} err={err} />;
  const bad = jobs.filter((j) => j.flags.some((f) => FLAGS[f]?.[1] === "warn"));
  return (
    <View>
      {bad.length === 0 && <Text style={s.muted}>Nothing flagged. Nice.</Text>}
      {bad.slice(0, 6).map((j) => (
        <Pressable key={j.projectId} onPress={() => c.onOpenProject(j.projectId)} style={s.card}>
          <View style={s.titleRow}><Text style={s.cardTitle} numberOfLines={1}>#{j.number} {j.client}</Text><Text style={s.muted}>{whole(j.contract)}</Text></View>
          <View style={s.rowWrap}>{j.flags.filter((f) => FLAGS[f]).map((f) => <Text key={f} style={[s.badge, s[FLAGS[f][1]], { marginTop: 4, marginRight: 6 }]}>{FLAGS[f][0]}</Text>)}</View>
        </Pressable>
      ))}
      {bad.length > 6 && <Text style={s.muted}>+{bad.length - 6} more</Text>}
      <More c={c} label="All jobs on HQ" to="HQ" />
    </View>
  );
}

function InvoicesDue({ c }: { c: Ctx }) {
  const [sum, err] = useLoad<HqSummary>(c, loadHqSummary);
  const s = c.s;
  if (!sum) return <Wait c={c} err={err} />;
  return (
    <View style={s.card}>
      <Text style={s.statLabel}>Receivable</Text>
      <Text style={s.statValue}>{whole(sum.receivable)}</Text>
      <Text style={[s.statLabel, sum.invoices_past_due > 0 && { color: s.warn.color as string, fontWeight: "700" }]}>
        {sum.open_invoices} open invoice{sum.open_invoices === 1 ? "" : "s"}{sum.invoices_past_due ? ` · ${sum.invoices_past_due} past due` : ""}{sum.not_invoiced ? ` · ${sum.not_invoiced} done, not invoiced` : ""}
      </Text>
      <Text style={s.statLabel}>Collected {whole(sum.collected_7d)} in the last 7 days</Text>
      <More c={c} label="Invoices & payments" to="Invoices & payments" />
    </View>
  );
}

function SalesCard({ c, team }: { c: Ctx; team?: boolean }) {
  const theme = useTheme();
  const [rows, err] = useLoad<SalesRow[]>(c, (id) => loadSalesReport(id, monthStart(), today()));
  const s = c.s;
  if (!rows) return <Wait c={c} err={err} />;
  const list = team ? rows : rows.filter((r) => r.profileId === c.myId);
  if (!team) {
    const r = list[0];
    if (!r) return <Text style={s.muted}>No sales numbers for you in this company.</Text>;
    const sold = r.soldEstimates + r.soldDesigns;
    return (
      <View style={[s.hero, { marginBottom: 0 }]}>
        <Text style={s.heroLabel}>Sold this month</Text>
        <Text style={s.heroValue} numberOfLines={1} adjustsFontSizeToFit>{whole(sold)}</Text>
        <Text style={s.heroSub}>{r.sold} sold · {r.quoted} quoted · {r.openQuotes} open ({whole(r.openValue)}){r.goal ? ` · goal ${whole(r.goal)}` : ""}</Text>
      </View>
    );
  }
  return (
    <View>
      {list.map((r) => {
        const sold = r.soldEstimates + r.soldDesigns;
        const g = r.goal ? Math.min(1, sold / r.goal) : null;
        return (
          <View key={r.profileId} style={s.card}>
            <View style={s.titleRow}><Text style={s.cardTitle}>{r.name}</Text><Text style={s.cardTitle}>{whole(sold)}</Text></View>
            {g !== null && <View style={{ height: 6, borderRadius: 3, backgroundColor: theme.border, marginVertical: 6, overflow: "hidden" }}><View style={{ width: `${g * 100}%`, height: 6, backgroundColor: theme.primary }} /></View>}
            <Text style={s.muted}>{r.sold} sold · {r.quoted} quoted · {r.openQuotes} open{r.goal ? ` · goal ${whole(r.goal)}` : ""}</Text>
          </View>
        );
      })}
      <More c={c} label="Sales" to="Sales" />
    </View>
  );
}

function CallList({ c }: { c: Ctx }) {
  const [calls, err, setCalls] = useLoad<CallItem[]>(c, loadCallList);
  const s = c.s;
  if (!calls) return <Wait c={c} err={err} />;
  const todo = calls.filter((x) => !x.calledAt);
  return (
    <View>
      {todo.length === 0 && <Text style={s.muted}>Everyone's been called. Nice.</Text>}
      {todo.slice(0, 6).map((x) => (
        <View key={(x.quoteId ?? x.projectId) + x.group} style={[s.card, s.titleRow]}>
          {x.quoteId ? (
            <Pressable onPress={async () => { await markCalled(x.quoteId!, true); setCalls(calls.map((y) => y === x ? { ...y, calledAt: new Date().toISOString() } : y)); }} style={s.checkbox} accessibilityLabel="Mark called" />
          ) : <View style={{ width: 22 }} />}
          <Pressable onPress={() => c.onOpenProject(x.projectId)} style={{ flex: 1, marginLeft: 10 }}>
            <Text style={s.cardTitle} numberOfLines={1}>{x.client} · {whole(x.amount)}</Text>
            <Text style={s.muted} numberOfLines={1}>{x.title} · {x.ageDays} days{x.group === "going_cold" ? " · going cold" : ""}</Text>
          </Pressable>
          {x.phone ? <Pressable onPress={() => Linking.openURL(`tel:${x.phone}`)}><Text style={s.link}>Call</Text></Pressable> : null}
        </View>
      ))}
      {todo.length > 6 && <Text style={s.muted}>+{todo.length - 6} more</Text>}
      <More c={c} label="Full call list" to="Sales" />
    </View>
  );
}

function Drafts({ c }: { c: Ctx }) {
  const [drafts, err] = useLoad<Draft[]>(c, loadStaleDrafts);
  const s = c.s;
  if (!drafts) return <Wait c={c} err={err} />;
  return (
    <View>
      {drafts.length === 0 && <Text style={s.muted}>No drafts waiting.</Text>}
      {drafts.slice(0, 5).map((d) => (
        <Pressable key={d.projectId + d.days} onPress={() => c.onOpenProject(d.projectId)} style={s.card}>
          <View style={s.titleRow}><Text style={s.cardTitle} numberOfLines={1}>{d.client}</Text><Text style={[s.badge, { marginTop: 0 }, d.days > 7 ? s.warn : s.notice]}>{d.days} days</Text></View>
          <Text style={s.muted} numberOfLines={1}>{d.title} · {whole(d.amount)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Balance({ c }: { c: Ctx }) {
  const s = c.s;
  const jobs = activeJobs(c);
  const bal = jobs.reduce((a, p) => a + revised(p) - p.payments.reduce((x, y) => x + y, 0), 0);
  return (
    <View style={[s.hero, { marginBottom: 0 }]}>
      <Text style={s.heroLabel}>{c.office ? "Balance due on active jobs" : "Balance due on my jobs"}</Text>
      <Text style={s.heroValue} numberOfLines={1} adjustsFontSizeToFit>{whole(bal)}</Text>
      <Text style={s.heroSub}>{jobs.length} active job{jobs.length === 1 ? "" : "s"}</Text>
    </View>
  );
}

function Waiting({ c }: { c: Ctx }) {
  const s = c.s;
  const isAdmin = c.roles.includes("admin");
  const items: { key: string; text: string; project: ProjectView; action?: { label: string; run: () => Promise<void> } }[] = [];
  for (const p of c.projects) {
    const mine = p.pmId === c.myId;
    for (const co of p.changeOrders) {
      if (isAdmin && co.flagged && !co.reviewed && co.status !== "draft") items.push({ key: `f-${co.id}`, text: `Review flagged ${co.title}`, project: p, action: { label: "Mark reviewed", run: () => c.onReviewCO(co.id) } });
      if ((mine || isAdmin) && co.status === "draft") items.push({ key: `d-${co.id}`, text: `${co.title} is still a draft`, project: p });
    }
    if (mine || isAdmin) for (const sub of p.subs.filter((x) => !x.signed)) items.push({ key: `s-${p.id}-${sub.id}`, text: `${sub.name} hasn't signed their contract (payments on hold)`, project: p });
  }
  return (
    <View>
      {items.length === 0 && <Text style={s.muted}>Nothing needs you right now.</Text>}
      {items.slice(0, 8).map((w) => (
        <View key={w.key} style={s.card}>
          <Text style={s.body1}>{w.text}</Text>
          <Text style={s.muted}>{w.project.client} · {w.project.name}</Text>
          <View style={[s.row, { marginVertical: 0 }]}>
            <Pressable onPress={() => c.onOpenProject(w.project.id)}><Text style={[s.link, { marginTop: 8, marginBottom: 0 }]}>Open project</Text></Pressable>
            {w.action && c.canEdit && <Pressable onPress={w.action.run}><Text style={[s.link, { marginTop: 8, marginBottom: 0, marginLeft: 16 }]}>{w.action.label}</Text></Pressable>}
          </View>
        </View>
      ))}
      {items.length > 8 && <Text style={s.muted}>+{items.length - 8} more</Text>}
    </View>
  );
}

function MyTasks({ c }: { c: Ctx }) {
  const s = c.s;
  const mine = c.myId ? c.tasks.filter((t) => t.assigneeId === c.myId) : c.tasks;
  const open = mine.filter((t) => t.status === "open").sort((a, b) => (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9"));
  const late = open.filter((t) => t.dueDate && t.dueDate < today()).length;
  return (
    <View>
      {c.canEdit && <AddTask s={s} people={c.people} myId={c.myId} projects={activeJobs(c)} onAdd={c.onAddTask} />}
      {late > 0 && <Text style={[s.badge, s.warn, { marginTop: 0, marginBottom: 8 }]}>{late} overdue</Text>}
      {open.length === 0 && <Text style={s.muted}>No open tasks.</Text>}
      {open.slice(0, 8).map((t) => <TaskRow key={t.id} s={s} t={t} canEdit={c.canEdit} onToggle={c.onToggleTask} onOpenProject={c.onOpenProject} />)}
      {open.length > 8 && <Text style={s.muted}>+{open.length - 8} more</Text>}
      <More c={c} label="All tasks" to="Tasks" />
    </View>
  );
}

function MyJobs({ c }: { c: Ctx }) {
  const s = c.s;
  const jobs = activeJobs(c);
  return (
    <View>
      {jobs.length === 0 && <Text style={s.muted}>No active jobs.</Text>}
      {jobs.slice(0, 6).map((p) => (
        <Pressable key={p.id} onPress={() => c.onOpenProject(p.id)} style={[s.card, s.titleRow]}>
          <View style={{ flex: 1 }}><Text style={s.cardTitle} numberOfLines={1}>{p.client}</Text><Text style={s.muted} numberOfLines={1}>{p.name} · {p.status} · PM {p.pm}</Text></View>
          <Text style={s.money}>{whole(revised(p))}</Text>
        </Pressable>
      ))}
      {jobs.length > 6 && <More c={c} label={`All ${jobs.length} jobs`} to="Projects" />}
    </View>
  );
}

function CoReview({ c }: { c: Ctx }) {
  const s = c.s;
  const mine = c.office ? c.projects : c.projects.filter((p) => p.pmId === c.myId);
  const all = mine.flatMap((p) => p.changeOrders.map((co) => ({ p, co })));
  const open = all.filter(({ co }) => ["draft", "approved", "sent"].includes(co.status));
  const review = all.filter(({ co }) => co.flagged && !co.reviewed && co.status !== "void");
  return (
    <View style={s.card}>
      <View style={s.titleRow}>
        <View><Text style={s.statLabel}>Open</Text><Text style={s.statValue}>{open.length}</Text><Text style={s.statLabel}>{whole(open.reduce((a, x) => a + x.co.price, 0))}</Text></View>
        <View><Text style={s.statLabel}>Owner review</Text><Text style={[s.statValue, review.length > 0 && { color: s.warn.color as string }]}>{review.length}</Text></View>
      </View>
      {open.slice(0, 4).map(({ p, co }) => (
        <Pressable key={co.id} onPress={() => c.onOpenProject(p.id)}><Text style={[s.muted, { marginTop: 6 }]} numberOfLines={1}>{p.client} · {co.title} · {whole(co.price)}</Text></Pressable>
      ))}
      <More c={c} label="Change orders" to="Change orders" />
    </View>
  );
}

function PayoutsWaiting({ c }: { c: Ctx }) {
  const [rows, err] = useLoad<PayoutView[]>(c, () => loadPayouts());
  const s = c.s;
  if (!rows) return <Wait c={c} err={err} />;
  const isAdmin = c.roles.includes("admin");
  const pm = rows.filter((p) => p.status === "awaiting_pm" && (p.pmId === c.myId || isAdmin) && p.company === c.company);
  const office = isAdmin ? rows.filter((p) => p.status === "awaiting_office" && p.company === c.company) : [];
  const late = rows.filter((p) => p.dueBy && p.dueBy < today() && !["paid", "void"].includes(p.status) && p.company === c.company);
  return (
    <View style={s.card}>
      <View style={s.titleRow}>
        <View><Text style={s.statLabel}>Needs PM okay</Text><Text style={s.statValue}>{pm.length}</Text><Text style={s.statLabel}>{whole(pm.reduce((a, p) => a + p.amount, 0))}</Text></View>
        {isAdmin && <View><Text style={s.statLabel}>Needs approval</Text><Text style={s.statValue}>{office.length}</Text><Text style={s.statLabel}>{whole(office.reduce((a, p) => a + p.amount, 0))}</Text></View>}
      </View>
      {late.length > 0 && <Text style={[s.badge, s.warn]}>{late.length} sub payment{late.length === 1 ? "" : "s"} past the 7-day rule</Text>}
      <More c={c} label="Payouts" to="Payouts" />
    </View>
  );
}

function MyCommissions({ c }: { c: Ctx }) {
  const [rows, err] = useLoad<MyPayout[]>(c, () => loadMyPayouts());
  const s = c.s;
  if (!rows) return <Wait c={c} err={err} />;
  const owed = rows.filter((p) => ["awaiting_pm", "awaiting_office", "approved"].includes(p.status));
  const paid = rows.filter((p) => p.status === "paid" && (p.paidAt ?? "") >= monthStart());
  const notYet = rows.filter((p) => p.status === "pending_trigger");
  return (
    <View style={s.card}>
      <View style={s.titleRow}>
        <View><Text style={s.statLabel}>Earned, not paid</Text><Text style={s.statValue}>{whole(owed.reduce((a, p) => a + p.amount, 0))}</Text></View>
        <View><Text style={s.statLabel}>Paid this month</Text><Text style={s.statValue}>{whole(paid.reduce((a, p) => a + p.amount, 0))}</Text></View>
      </View>
      {notYet.length > 0 && <Text style={s.statLabel}>{whole(notYet.reduce((a, p) => a + p.amount, 0))} more once milestones are paid</Text>}
      <More c={c} label="My commissions" to="My commissions" />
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
