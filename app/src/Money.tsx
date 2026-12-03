// Money tab on a project, and the Payouts page (approvals + my commissions).
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import { formatUSD } from "@fsc/core";
import type { S } from "./styles";
import { useTheme } from "./theme";
import { supabase } from "./supabase";
import { loadNoCommission, setNoCommission } from "./adminData";
import { loadCompanyStaff, type Me, type Person, type ProjectView, type StaffOption } from "./data";
import type { CompanySlug } from "./sampleData";
import {
  approvePayout, createAdvance, createBackcharge, createClawback, loadPayouts, loadSubNames, loadProjectMoney, markPayoutPaid, okayPayout, recordPayment, releaseBonuses,
  setMilestoneStatus, type PayoutView, type ProjectMoney,
  createDesign, loadDesign, plantingPlanDelivered, recordDesignPayment, type DesignContract,
  payoutChecklist, type CheckItem, loadDesignChanges, billDesignChange, payDesignChange, companyDesignRate, type DesignChange,
  companyIdFor,
} from "./moneyData";
import { OfferDesignBox } from "./DesignOffers";

const whole = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const fmt = (d?: string) => (d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");
const METHODS: [string, string][] = [["check", "Check"], ["ach", "ACH"], ["card", "Card"], ["financing_wells_fargo", "Wells Fargo"], ["financing_regions", "Regions"]];
const STATUS: Record<string, string> = { upcoming: "Upcoming", ready: "Work complete", invoiced: "Invoiced", paid: "Paid" };

// ------------------------------------------------------------------ project Money tab

export function ProjectMoneyTab({ s, project, canEdit, onChanged }: { s: S; project: ProjectView; canEdit: boolean; onChanged: () => void }) {
  const theme = useTheme();
  const [m, setM] = useState<ProjectMoney | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [paying, setPaying] = useState<{ milestoneId?: string; changeOrderId?: string; left: number } | null>(null);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("check");

  const reload = useCallback(async () => {
    if (!canEdit) { setM({ milestones: [], changeOrders: [], payments: [] }); return; }
    try { setM(await loadProjectMoney(project.id)); } catch (e: any) { setProblem(e.message); }
  }, [project.id, canEdit]);
  useEffect(() => { reload(); }, [reload]);

  const run = async (fn: () => Promise<void>) => {
    setProblem(null);
    try { await fn(); await reload(); onChanged(); } catch (e: any) { setProblem(e?.message ?? String(e)); }
  };
  if (!m) return <ActivityIndicator color={theme.primary} />;
  if (!canEdit) return <Text style={[s.badge, s.notice]}>Sample preview: sign in to see invoices and payments.</Text>;

  const startPay = (p: { milestoneId?: string; changeOrderId?: string; left: number }) => { setPaying(p); setAmount(String(p.left / 100)); };
  const savePay = () => paying && run(async () => {
    await recordPayment(project.id, { milestoneId: paying.milestoneId, changeOrderId: paying.changeOrderId, amount: Math.round(Number(amount) * 100), method });
    setPaying(null);
  });
  const payForm = (key: string) => paying && (paying.milestoneId === key || paying.changeOrderId === key) && (
    <View style={{ marginTop: 10 }}>
      <View style={s.row}>
        <TextInput style={s.input} keyboardType="numeric" value={amount} onChangeText={setAmount} placeholder="Amount ($)" placeholderTextColor={theme.textMuted} />
        <Pressable style={[s.button, { marginTop: 0 }]} onPress={savePay}><Text style={s.buttonText}>Record</Text></Pressable>
        <Pressable onPress={() => setPaying(null)}><Text style={[s.link, { marginTop: 12 }]}>Cancel</Text></Pressable>
      </View>
      <View style={s.rowWrap}>
        {METHODS.map(([k, l]) => (
          <Pressable key={k} onPress={() => setMethod(k)} style={[s.chip, { marginTop: 6 }, method === k && s.chipOn]}><Text style={[s.chipText, method === k && s.chipTextOn]}>{l}</Text></Pressable>
        ))}
      </View>
    </View>
  );

  return (
    <View>
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
      <NoCommission s={s} projectId={project.id} />
      <Text style={s.h2}>Payment schedule</Text>
      {m.milestones.length === 0 && <Text style={s.muted}>No payment schedule yet. Build it in the quote.</Text>}
      {m.milestones.map((ms) => {
        const left = ms.amount - ms.paid;
        return (
          <View key={ms.id} style={s.card}>
            <View style={s.titleRow}>
              <View style={{ flex: 1 }}>
                <Text style={s.cardTitle}>{ms.name}</Text>
                <Text style={s.muted}>{whole(ms.amount)}{ms.paid ? ` · paid ${whole(ms.paid)}` : ""}</Text>
              </View>
              <Text style={[s.badge, { marginTop: 0 }, ms.status === "paid" ? s.good : ms.status === "invoiced" ? s.info : ms.status === "ready" ? s.notice : {}]}>{STATUS[ms.status] ?? ms.status}</Text>
            </View>
            {ms.status !== "paid" && (
              <View style={[s.row, { marginVertical: 0, flexWrap: "wrap" }]}>
                {ms.status === "upcoming" && !ms.isDeposit && <Pressable onPress={() => run(() => setMilestoneStatus(ms.id, "ready"))}><Text style={[s.link, { marginTop: 8, marginRight: 16 }]}>Work complete (PM)</Text></Pressable>}
                {ms.status !== "invoiced" && <Pressable onPress={() => run(() => setMilestoneStatus(ms.id, "invoiced"))}><Text style={[s.link, { marginTop: 8, marginRight: 16 }]}>Mark invoiced</Text></Pressable>}
                <Pressable onPress={() => startPay({ milestoneId: ms.id, left })}><Text style={[s.link, { marginTop: 8 }]}>Record payment</Text></Pressable>
              </View>
            )}
            {payForm(ms.id)}
          </View>
        );
      })}
      {m.changeOrders.length > 0 && <Text style={s.h2}>Signed change orders (paid up front)</Text>}
      {m.changeOrders.map((co) => (
        <View key={co.id} style={s.card}>
          <View style={s.titleRow}>
            <Text style={s.body1}>CO {co.number}: {co.title}</Text>
            <Text style={[s.badge, { marginTop: 0 }, co.paid >= co.price ? s.good : s.notice]}>{co.paid >= co.price ? "Paid" : `${whole(co.price - co.paid)} due`}</Text>
          </View>
          {co.paid < co.price && <Pressable onPress={() => startPay({ changeOrderId: co.id, left: co.price - co.paid })}><Text style={[s.link, { marginTop: 8 }]}>Record payment</Text></Pressable>}
          {payForm(co.id)}
        </View>
      ))}
      {m.payments.length > 0 && <Text style={s.h2}>Payments received</Text>}
      {m.payments.map((p) => (
        <View key={p.id} style={[s.card, s.titleRow, { paddingVertical: 12 }]}>
          <Text style={s.body1}>{p.what} · {METHODS.find(([k]) => k === p.method)?.[1] ?? p.method} · {fmt(p.receivedAt)}</Text>
          <Text style={s.money}>{formatUSD(p.amount)}</Text>
        </View>
      ))}
    </View>
  );
}

// ------------------------------------------------------------------ Payouts page

const KIND: Record<string, string> = {
  sub_payment: "Sub payment", sales_commission: "Sales commission", pm_commission: "PM commission", co_commission: "Change order commission",
  co_bonus: "Month-end bonus", design_payout: "Design payout", planting_plan: "Planting plan", clawback: "Clawback",
  advance: "Advance (comes out of the next payout)", backcharge: "Back-charge (comes out of the next payment)",
};
const STAGE: Record<string, string> = {
  pending_trigger: "Waiting for month end", awaiting_pm: "Waiting on PM", awaiting_office: "Waiting on office approval",
  approved: "Approved, not paid", paid: "Paid", void: "Void",
};

export function PayoutsPage({ s, me, company, people, projects }: { s: S; me: Me | null; company: CompanySlug; people: Person[]; projects: ProjectView[] }) {
  const theme = useTheme();
  const [list, setList] = useState<PayoutView[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [paying, setPaying] = useState<string | null>(null);
  const [check, setCheck] = useState("");
  const isAdmin = me?.roles.includes("admin") ?? false;

  const reload = useCallback(async () => { try { setList(await loadPayouts()); } catch (e: any) { setProblem(e.message); } }, []);
  useEffect(() => { if (me) reload(); else setList([]); }, [me, reload]);
  const run = async (fn: () => Promise<void>, ok?: string) => {
    setProblem(null); setToast(null);
    try { await fn(); await reload(); if (ok) setToast(ok); } catch (e: any) { setProblem(e?.message ?? String(e)); }
  };

  const here = useMemo(() => (list ?? []).filter((p) => !p.company || p.company === company), [list, company]);
  if (!me) return <Text style={[s.badge, s.notice]}>Sample preview: sign in to see payouts and commissions.</Text>;
  if (!list) return <ActivityIndicator color={theme.primary} />;

  const forPm = here.filter((p) => p.status === "awaiting_pm" && (p.pmId === me.id || isAdmin));
  const forOffice = isAdmin ? here.filter((p) => p.status === "awaiting_office") : [];
  const toPay = isAdmin ? here.filter((p) => p.status === "approved" && p.kind !== "clawback" && p.kind !== "backcharge") : [];
  const bonuses = here.filter((p) => p.kind === "co_bonus" && p.status === "pending_trigger");
  const mine = list.filter((p) => p.payeeProfileId === me.id);
  const sum = (xs: PayoutView[]) => xs.reduce((a, p) => a + p.amount, 0);

  const Row = ({ p, actions }: { p: PayoutView; actions?: React.ReactNode }) => (
    <View style={s.card}>
      {p.kind === "sub_payment" && p.dueBy && p.status !== "paid" && <DueBadge s={s} dueBy={p.dueBy} />}
      <View style={s.titleRow}>
        <View style={{ flex: 1 }}>
          <Text style={s.cardTitle}>{p.payee}</Text>
          <Text style={s.muted}>{KIND[p.kind] ?? p.kind}{p.trigger ? ` · ${p.trigger.replace(/_/g, " ")}` : ""}{p.project ? ` · ${p.project}` : ""}</Text>
          {p.note && <Text style={[s.statLabel, { marginTop: 2 }]}>{p.note}</Text>}
        </View>
        <Text style={[s.money, p.amount < 0 && { color: theme.warn.fg }]}>{formatUSD(p.amount)}</Text>
      </View>
      {p.kind === "sub_payment" && p.status !== "paid" && <Checklist s={s} payoutId={p.id} />}
      {actions}
    </View>
  );

  return (
    <View style={{ maxWidth: 1000 }}>
      <Text style={s.title}>Payouts</Text>
      <Text style={s.muted}>Sub payments and commissions. Flow: PM okays sub payments → office approves → paid by check or ACH.</Text>
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
      {toast && <Text style={[s.badge, s.good]}>✓ {toast}</Text>}

      <View style={[s.statRow, { flexWrap: "wrap" }]}>
        <View style={[s.hero, { flex: 1.3, minWidth: 220, marginBottom: 0 }]}>
          <Text style={s.heroLabel}>My commissions earned (not yet paid)</Text>
          <Text style={s.heroValue} numberOfLines={1} adjustsFontSizeToFit>{whole(sum(mine.filter((p) => p.status !== "paid" && p.status !== "void")))}</Text>
          <Text style={s.heroSub}>{whole(sum(mine.filter((p) => p.status === "paid")))} paid to date</Text>
        </View>
        <View style={[s.stat, { minWidth: 150 }]}><Text style={s.statLabel}>Waiting on me</Text><Text style={s.statValue}>{forPm.length + forOffice.length + toPay.length}</Text></View>
        {isAdmin && <View style={[s.stat, { minWidth: 150 }]}><Text style={s.statLabel}>Approved, to pay</Text><Text style={s.statValue}>{whole(sum(toPay))}</Text></View>}
      </View>

      {forPm.length > 0 && <Text style={s.h2}>Sub payments to okay (PM)</Text>}
      {forPm.map((p) => <Row key={p.id} p={p} actions={<Pressable onPress={() => run(() => okayPayout(p.id), "Sent to office for approval")}><Text style={[s.link, { marginTop: 8, marginBottom: 0 }]}>Okay this payment</Text></Pressable>} />)}

      {forOffice.length > 0 && <Text style={s.h2}>Waiting for your approval</Text>}
      {forOffice.map((p) => <Row key={p.id} p={p} actions={<Pressable onPress={() => run(() => approvePayout(p.id), "Approved")}><Text style={[s.link, { marginTop: 8, marginBottom: 0 }]}>Approve</Text></Pressable>} />)}

      {toPay.length > 0 && <Text style={s.h2}>Approved: pay these</Text>}
      {toPay.map((p) => (
        <Row key={p.id} p={p} actions={paying === p.id ? (
          <View style={s.row}>
            <TextInput style={s.input} value={check} onChangeText={setCheck} placeholder="Check # (leave empty for ACH)" placeholderTextColor={theme.textMuted} />
            <Pressable style={[s.button, { marginTop: 0 }]} onPress={() => run(async () => { await markPayoutPaid(p.id, check.trim() ? "check" : "ach", check); setPaying(null); setCheck(""); }, "Marked paid")}>
              <Text style={s.buttonText}>{check.trim() ? "Paid by check" : "Paid by ACH"}</Text>
            </Pressable>
          </View>
        ) : <Pressable onPress={() => setPaying(p.id)}><Text style={[s.link, { marginTop: 8, marginBottom: 0 }]}>Mark paid</Text></Pressable>} />
      ))}

      {isAdmin && bonuses.length > 0 && (
        <View style={[s.card, { marginTop: 16 }]}>
          <Text style={s.body1}>{bonuses.length} month-end change order bonus{bonuses.length > 1 ? "es" : ""} waiting ({whole(sum(bonuses))}).</Text>
          <Pressable style={s.button} onPress={() => run(async () => { const n = await releaseBonuses(); setToast(`${n} bonus(es) released for approval`); })}>
            <Text style={s.buttonText}>Release month-end bonuses</Text>
          </Pressable>
        </View>
      )}

      {(isAdmin || me.roles.includes("pm")) && (
        <Adjustments s={s} isAdmin={isAdmin} people={people} projects={projects}
          onSave={(kind, proj, who, amt, note) => run(() =>
            kind === "clawback" ? createClawback(who.profileId!, proj, amt, note)
            : kind === "advance" ? createAdvance(proj, who, amt, note)
            : createBackcharge(proj, who.subId!, amt, note),
            kind === "clawback" ? "Clawback recorded" : kind === "advance" ? "Advance sent for approval" : "Back-charge recorded")} />
      )}

      <Text style={s.h2}>My commissions</Text>
      {mine.length === 0 && <Text style={s.muted}>Nothing yet.</Text>}
      {mine.map((p) => (
        <View key={p.id} style={[s.card, s.titleRow, { paddingVertical: 12 }]}>
          <View style={{ flex: 1 }}>
            <Text style={s.body1}>{KIND[p.kind] ?? p.kind}{p.project ? ` · ${p.project}` : ""}</Text>
            <Text style={s.muted}>{STAGE[p.status] ?? p.status}{p.paidAt ? ` · ${fmt(p.paidAt)}${p.checkNumber ? ` · check ${p.checkNumber}` : p.paidMethod ? ` · ${p.paidMethod.toUpperCase()}` : ""}` : ""}</Text>
          </View>
          <Text style={[s.money, p.amount < 0 && { color: theme.warn.fg }]}>{formatUSD(p.amount)}</Text>
        </View>
      ))}

      {isAdmin && (
        <>
          <Text style={s.h2}>All payouts ({here.length})</Text>
          {here.slice(0, 60).map((p) => (
            <View key={p.id} style={[s.titleRow, { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: theme.border }]}>
              <Text style={[s.body1, { flex: 2 }]} numberOfLines={1}>{p.payee} · {KIND[p.kind] ?? p.kind}</Text>
              <Text style={[s.statLabel, { flex: 1.5 }]} numberOfLines={1}>{STAGE[p.status] ?? p.status}</Text>
              <Text style={[s.body1, { flex: 1, textAlign: "right" }]}>{formatUSD(p.amount)}</Text>
            </View>
          ))}
        </>
      )}
    </View>
  );
}

function DueBadge({ s, dueBy }: { s: S; dueBy: string }) {
  const days = Math.round((new Date(`${dueBy}T12:00:00`).getTime() - Date.now()) / 86400000);
  return (
    <Text style={[s.badge, { marginTop: 0, marginBottom: 6 }, days < 0 ? s.warn : days <= 2 ? s.notice : s.info]}>
      {days < 0 ? `Overdue ${-days} day${days === -1 ? "" : "s"} (CA 7-day rule)` : days === 0 ? "Due today (CA 7-day rule)" : `Due in ${days} day${days === 1 ? "" : "s"}`}
    </Text>
  );
}

function Checklist({ s, payoutId }: { s: S; payoutId: string }) {
  const theme = useTheme();
  const [items, setItems] = useState<CheckItem[] | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => { payoutChecklist(payoutId).then(setItems).catch(() => setItems([])); }, [payoutId]);
  if (!items) return null;
  const blockers = items.filter((i) => !i.ok && i.blocking);
  const warnings = items.filter((i) => !i.ok && !i.blocking);
  return (
    <View style={{ marginTop: 8 }}>
      <Pressable onPress={() => setOpen(!open)}>
        <Text style={[s.statLabel, { fontWeight: "700", color: blockers.length ? theme.warn.fg : warnings.length ? theme.notice.fg : theme.good.fg }]}>
          {blockers.length ? `On hold: ${blockers.map((b) => b.name).join(", ")}` : warnings.length ? `Ready, ${warnings.length} item(s) to check` : "Ready to pay ✓"} {open ? "▲" : "▼"}
        </Text>
      </Pressable>
      {open && items.map((i) => (
        <Text key={i.name} style={[s.statLabel, { marginTop: 2 }]}>
          <Text style={{ color: i.ok ? theme.good.fg : i.blocking ? theme.warn.fg : theme.notice.fg, fontWeight: "800" }}>{i.ok ? "✓" : i.blocking ? "✕" : "!"}</Text> {i.name}: {i.detail}
        </Text>
      ))}
    </View>
  );
}

type AdjKind = "advance" | "backcharge" | "clawback";
const ADJ: [AdjKind, string, string][] = [
  ["advance", "Advance", "Money paid ahead to a person or sub. It comes out of their next payout automatically."],
  ["backcharge", "Back-charge a sub", "What a sub owes for damage. It comes out of their next payment automatically."],
  ["clawback", "Clawback", "Take back commission already earned (manual, needs a note)."],
];

function Adjustments({ s, isAdmin, people, projects, onSave }: { s: S; isAdmin: boolean; people: Person[]; projects: ProjectView[];
  onSave: (kind: AdjKind, projectId: string, who: { profileId?: string; subId?: string }, amount: number, note: string) => void }) {
  const theme = useTheme();
  const [kind, setKind] = useState<AdjKind | null>(null);
  const [subs, setSubs] = useState<{ id: string; name: string }[]>([]);
  const [who, setWho] = useState<{ profileId?: string; subId?: string }>({});
  const [find, setFind] = useState("");
  const [proj, setProj] = useState<string | undefined>();
  const [amt, setAmt] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => { if (kind) loadSubNames().then(setSubs).catch(() => setSubs([])); }, [kind]);
  const kinds = ADJ.filter(([k]) => isAdmin || k === "backcharge");
  if (!kind) return (
    <View style={[s.rowWrap, { marginTop: 16 }]}>
      {kinds.map(([k, label]) => <Pressable key={k} onPress={() => { setKind(k); setWho({}); }}><Text style={[s.link, { marginRight: 18 }]}>{label}…</Text></Pressable>)}
    </View>
  );
  const allowPeople = kind !== "backcharge", allowSubs = kind !== "clawback";
  const q = find.toLowerCase();
  const matches = find ? [
    ...(allowPeople ? people.filter((p) => p.name.toLowerCase().includes(q)).map((p) => ({ key: `p${p.id}`, name: p.name, who: { profileId: p.id } })) : []),
    ...(allowSubs ? subs.filter((x) => x.name.toLowerCase().includes(q)).map((x) => ({ key: `s${x.id}`, name: x.name, who: { subId: x.id } })) : []),
  ].slice(0, 8) : [];
  const chosen = who.profileId ? people.find((p) => p.id === who.profileId)?.name : who.subId ? subs.find((x) => x.id === who.subId)?.name : undefined;
  const [, title, help] = ADJ.find(([k]) => k === kind)!;
  const ready = !!chosen && !!proj && Number(amt) > 0 && note.trim().length > 0;
  return (
    <View style={[s.card, { marginTop: 16 }]}>
      <View style={s.titleRow}>
        <Text style={s.cardTitle}>{title}</Text>
        <Pressable onPress={() => setKind(null)}><Text style={s.link}>Cancel</Text></Pressable>
      </View>
      <Text style={s.muted}>{help}</Text>
      <TextInput style={[s.input, { flex: 0, marginTop: 8 }]} value={find} onChangeText={setFind}
        placeholder={chosen ? `Paid to: ${chosen}` : allowPeople && allowSubs ? "Search person or sub" : allowSubs ? "Search sub" : "Search person"} placeholderTextColor={theme.textMuted} />
      <View style={s.rowWrap}>{matches.map((m) => <Pressable key={m.key} onPress={() => { setWho(m.who); setFind(""); }} style={[s.chip, { marginTop: 6 }]}><Text style={s.chipText}>{m.name}</Text></Pressable>)}</View>
      <Text style={[s.statLabel, { marginTop: 8 }]}>Job</Text>
      <View style={s.rowWrap}>{projects.slice(0, 12).map((p) => <Pressable key={p.id} onPress={() => setProj(p.id)} style={[s.chip, { marginTop: 6 }, proj === p.id && s.chipOn]}><Text style={[s.chipText, proj === p.id && s.chipTextOn]}>{p.client}</Text></Pressable>)}</View>
      <TextInput style={[s.input, { flex: 0, marginTop: 8 }]} keyboardType="numeric" value={amt} onChangeText={setAmt} placeholder="Amount ($)" placeholderTextColor={theme.textMuted} />
      <TextInput style={[s.input, { flex: 0, marginTop: 8 }]} value={note} onChangeText={setNote} placeholder="What it's for (required)" placeholderTextColor={theme.textMuted} />
      <Pressable style={[s.button, !ready && { opacity: 0.5 }]} disabled={!ready}
        onPress={() => { onSave(kind, proj!, who, Math.round(Number(amt) * 100), note.trim()); setKind(null); setAmt(""); setNote(""); setWho({}); }}>
        <Text style={s.buttonText}>Save {title.toLowerCase()}</Text>
      </Pressable>
    </View>
  );
}

// ------------------------------------------------------------------ Design tab

const STAGES: ["deposit" | "concept" | "final", string, number][] = [["deposit", "Deposit (10%)", 0.1], ["concept", "Concept meeting (50%)", 0.5], ["final", "Final (40%)", 0.4]];

export function DesignTab({ s, project, canEdit, company }: { s: S; project: ProjectView; canEdit: boolean; company: CompanySlug }) {
  const theme = useTheme();
  const [dc, setDc] = useState<DesignContract | null | undefined>(undefined);
  const [designers, setDesigners] = useState<StaffOption[]>([]);
  const [designer, setDesigner] = useState<string | undefined>();
  const [price, setPrice] = useState("");
  const [method, setMethod] = useState("card");
  const [extra, setExtra] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [companyId, setCompanyId] = useState<string | null>(null);
  useEffect(() => { companyIdFor(company).then(setCompanyId).catch(() => setCompanyId(null)); }, [company]);

  const reload = useCallback(async () => {
    if (!canEdit) { setDc(null); return; }
    try {
      const [d, staff] = await Promise.all([loadDesign(project.id), loadCompanyStaff(company)]);
      setDc(d); setDesigners(staff.filter((x) => x.role === "designer"));
      if (d?.designerId) setDesigner(d.designerId);
    } catch (e: any) { setProblem(e.message); }
  }, [project.id, canEdit, company]);
  useEffect(() => { reload(); }, [reload]);
  const run = async (fn: () => Promise<void>, ok?: string) => {
    setProblem(null); setToast(null);
    try { await fn(); await reload(); if (ok) setToast(ok); } catch (e: any) { setProblem(e?.message ?? String(e)); }
  };

  if (!canEdit) return <Text style={[s.badge, s.notice]}>Sample preview: sign in to set up design contracts.</Text>;
  if (dc === undefined) return <ActivityIndicator color={theme.primary} />;

  const designerChips = (
    <View style={s.rowWrap}>
      {designers.map((x) => (
        <Pressable key={x.id} onPress={() => setDesigner(x.id)} style={[s.chip, { marginTop: 6 }, designer === x.id && s.chipOn]}>
          <Text style={[s.chipText, designer === x.id && s.chipTextOn]}>{x.name}</Text>
        </Pressable>
      ))}
    </View>
  );
  const methods = (
    <View style={s.rowWrap}>
      {METHODS.slice(0, 3).map(([k, l]) => (
        <Pressable key={k} onPress={() => setMethod(k)} style={[s.chip, { marginTop: 6 }, method === k && s.chipOn]}><Text style={[s.chipText, method === k && s.chipTextOn]}>{l}</Text></Pressable>
      ))}
    </View>
  );

  return (
    <View>
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
      {toast && <Text style={[s.badge, s.good]}>✓ {toast}</Text>}
      {!dc && companyId && <OfferDesignBox s={s} projectId={project.id} companyId={companyId} onAccepted={(id) => setDesigner((cur) => cur ?? id)} />}
      {!dc ? (
        <View style={s.card}>
          <Text style={s.cardTitle}>Design contract</Text>
          <Text style={s.muted}>A design is its own contract: 10% deposit, 50% at the concept meeting, 40% at final. The designer earns 60% and the salesperson 20%, half at concept and half at final.</Text>
          <Text style={[s.statLabel, { marginTop: 10 }]}>Designer</Text>
          {designerChips}
          <View style={s.row}>
            <TextInput style={s.input} keyboardType="numeric" value={price} onChangeText={setPrice} placeholder="Design price ($)" placeholderTextColor={theme.textMuted} />
            <Pressable style={[s.button, { marginTop: 0 }]} onPress={() => designer && Number(price) > 0
              ? run(() => createDesign(project.id, designer, Math.round(Number(price) * 100)), "Design contract created")
              : setProblem("Choose the designer and enter the price.")}>
              <Text style={s.buttonText}>Create design contract</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View>
          <View style={[s.statRow, { flexWrap: "wrap" }]}>
            <View style={[s.hero, { flex: 1, minWidth: 200, marginBottom: 0 }]}>
              <Text style={s.heroLabel}>Design contract</Text>
              <Text style={s.heroValue}>{whole(dc.price)}</Text>
              <Text style={s.heroSub}>{designers.find((x) => x.id === dc.designerId)?.name ?? "Designer"} · {dc.status === "complete" ? "Complete" : "In progress"}</Text>
            </View>
          </View>
          {STAGES.map(([stage, label]) => {
            const due = stage === "final" ? dc.price - Math.round(dc.price * 0.1) - Math.round(dc.price * 0.5) : Math.round(dc.price * (stage === "deposit" ? 0.1 : 0.5));
            const paid = dc.paid[stage] ?? 0;
            return (
              <View key={stage} style={s.card}>
                <View style={s.titleRow}>
                  <Text style={s.cardTitle}>{label}</Text>
                  <Text style={[s.badge, { marginTop: 0 }, paid >= due ? s.good : s.notice]}>{paid >= due ? "Paid" : `${whole(due - paid)} due`}</Text>
                </View>
                {paid < due && (
                  <>
                    {methods}
                    <Pressable onPress={() => run(() => recordDesignPayment(project.id, dc.id, stage, due - paid, method), `${label} payment recorded`)}>
                      <Text style={[s.link, { marginTop: 8 }]}>Record {whole(due - paid)} payment</Text>
                    </Pressable>
                  </>
                )}
              </View>
            );
          })}
          <DesignChanges s={s} projectId={project.id} designId={dc.id} company={company} method={method} methods={methods} onDone={(m) => run(async () => undefined, m)} />
          <View style={s.card}>
            <Text style={s.cardTitle}>Additional design invoice</Text>
            <Text style={s.muted}>Extra design work billed separately. The designer earns 60% once it's paid.</Text>
            <View style={s.row}>
              <TextInput style={s.input} keyboardType="numeric" value={extra} onChangeText={setExtra} placeholder="Amount paid ($)" placeholderTextColor={theme.textMuted} />
              <Pressable style={[s.button, { marginTop: 0 }]} onPress={() => Number(extra) > 0 && run(async () => { await recordDesignPayment(project.id, dc.id, "additional", Math.round(Number(extra) * 100), method); setExtra(""); }, "Additional design payment recorded")}>
                <Text style={s.buttonText}>Record payment</Text>
              </Pressable>
            </View>
          </View>
        </View>
      )}
      <View style={s.card}>
        <Text style={s.cardTitle}>Planting plan</Text>
        <Text style={s.muted}>When the planting plan is delivered, the designer earns a flat $350.</Text>
        {designerChips}
        <Pressable style={s.button} onPress={() => designer ? run(() => plantingPlanDelivered(project.id, designer), "Planting plan payout queued ($350)") : setProblem("Choose the designer.")}>
          <Text style={s.buttonText}>Planting plan delivered</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Changes after the final design meeting: billed by the hour with a minimum (FiveSTAR/Capital: $150/hr, 2 hours). */
function DesignChanges({ s, projectId, designId, company, method, methods, onDone }: { s: S; projectId: string; designId: string; company: CompanySlug;
  method: string; methods: React.ReactNode; onDone: (msg: string) => void }) {
  const theme = useTheme();
  const [list, setList] = useState<DesignChange[] | null>(null);
  const [rate, setRate] = useState<{ rate: number; minHours: number } | null>(null);
  const [hours, setHours] = useState("");
  const [what, setWhat] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const reload = () => loadDesignChanges(designId).then(setList).catch((e) => setProblem(e.message));
  useEffect(() => { reload(); companyDesignRate(company).then(setRate).catch(() => undefined); }, [designId, company]);
  const h = Number(hours) || 0;
  const preview = rate && h > 0 ? Math.round(Math.max(h, rate.minHours) * rate.rate) : 0;
  const bill = async () => {
    setProblem(null);
    if (!what.trim()) return setProblem("Say what changed.");
    if (h <= 0) return setProblem("Enter the hours spent.");
    try { const amt = await billDesignChange(designId, h, what); setHours(""); setWhat(""); await reload(); onDone(`Design change billed: ${whole(amt)}`); }
    catch (e: any) { setProblem(e.message); }
  };
  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>Design changes after the final meeting</Text>
      <Text style={s.muted}>{rate ? `${whole(rate.rate)}/hour, ${rate.minHours}-hour minimum.` : ""} The designer earns 60% once it's paid.</Text>
      {(list ?? []).map((c) => (
        <View key={c.id} style={[s.titleRow, { marginTop: 8 }]}>
          <View style={{ flex: 1 }}>
            <Text style={s.body1}>{c.description}</Text>
            <Text style={s.statLabel}>{c.hours} h worked · billed {c.billedHours} h × {whole(c.rate)} = {whole(c.amount)} · {new Date(c.createdAt).toLocaleDateString()}</Text>
          </View>
          {c.paidAt ? <Text style={[s.badge, s.good, { marginTop: 0 }]}>Paid</Text> : (
            <Pressable onPress={() => payDesignChange(projectId, c.id, c.amount - c.paid, method).then(reload).then(() => onDone("Design change payment recorded")).catch((e) => setProblem(e.message))}>
              <Text style={s.link}>Record {whole(c.amount - c.paid)} paid</Text>
            </Pressable>
          )}
        </View>
      ))}
      {list && list.some((c) => !c.paidAt) && methods}
      <View style={[s.row, { flexWrap: "wrap" }]}>
        <TextInput style={[s.input, { flex: 2, minWidth: 200 }]} value={what} onChangeText={setWhat} placeholder="What changed (e.g. move fire pit, new plant list)" placeholderTextColor={theme.textMuted} />
        <TextInput style={[s.input, { maxWidth: 110 }]} keyboardType="numeric" value={hours} onChangeText={setHours} placeholder="Hours" placeholderTextColor={theme.textMuted} />
        <Pressable style={[s.button, { marginTop: 0 }]} onPress={bill}><Text style={s.buttonText}>{preview ? `Bill ${whole(preview)}` : "Bill"}</Text></Pressable>
      </View>
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
    </View>
  );
}

/** Admins can mark a job no-commission (house or at-cost jobs): no sales, PM or change order commission is created. */
function NoCommission({ s, projectId }: { s: S; projectId: string }) {
  const [on, setOn] = useState<boolean | null>(null);
  const [admin, setAdmin] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    loadNoCommission(projectId).then(setOn).catch(() => setOn(null));
    supabase.rpc("is_admin").then(({ data }) => setAdmin(!!data));
  }, [projectId]);
  if (on === null || (!admin && !on)) return null;
  if (!admin) return <Text style={[s.badge, s.notice]}>No commission on this job</Text>;
  return (
    <View style={[s.rowWrap, { marginTop: 4 }]}>
      <Pressable onPress={() => setNoCommission(projectId, !on).then(() => setOn(!on)).catch((e) => setProblem(e.message))} style={[s.chip, on && s.chipOn]}>
        <Text style={[s.chipText, on && s.chipTextOn]}>{on ? "No commission on this job ✓" : "Mark job no-commission"}</Text>
      </Pressable>
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
    </View>
  );
}
