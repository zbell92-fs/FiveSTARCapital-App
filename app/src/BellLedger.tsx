// Bell Landscape payback ledger: private to the person it belongs to (Zachary Bell) and the owner (Tim). Not company-branded data:
// it spans both companies' commissions. Rules: packages/core/src/bell.ts. Access: supabase/migrations/20261207001000_bell_ledger.sql.
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View, useWindowDimensions } from "react-native";
import { bellLedger, type BellManual, type BellPayment } from "@fsc/core";
import type { S } from "./styles";
import { useTheme } from "./theme";
import { supabase } from "./supabase";

type Row = Record<string, any>;
const must = <T,>(r: { data: T; error: any }): T => { if (r.error) throw new Error(r.error.message); return r.data; };
const money = (c: number) => (c < 0 ? "-" : "") + (Math.abs(c) / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const paren = (c: number) => (c < 0 ? `(${money(-c)})` : money(c));
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const short = (d: string) => { const [y, m, dd] = d.split("-"); return `${+m}/${+dd}/${y.slice(2)}`; };
const KIND = { charge: "Salary + car", pay: "Commission", adjust: "Correction", bonus: "Bonus" } as const;

export async function loadMyBellLedgers(): Promise<{ id: string; name: string }[]> {
  const rows = must(await supabase.rpc("my_bell_ledgers")) as Row[] | null;
  return (rows ?? []).map((r) => ({ id: r.profile_id, name: r.full_name }));
}

export function BellLedgerPage({ s, people }: { s: S; people: { id: string; name: string }[] }) {
  const theme = useTheme();
  const narrow = useWindowDimensions().width < 700;
  const [who, setWho] = useState(people[0]?.id);
  const [set, setSet] = useState<Row | null>(null);
  const [pays, setPays] = useState<Row[]>([]);
  const [manual, setManual] = useState<Row[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [form, setForm] = useState({ kind: "bonus" as "bonus" | "adjust", date: iso(new Date()), amount: "", note: "" });
  const [draft, setDraft] = useState({ salary: "", car: "", start: "" });
  const [msg, setMsg] = useState<string | null>(null);
  const [sure, setSure] = useState<string | null>(null);

  const load = async () => {
    if (!who) return;
    const b = must(await supabase.from("bell_ledgers").select("*").eq("profile_id", who).single()) as Row;
    const p = must(await supabase.rpc("bell_payments", { p_profile: who })) as Row[];
    const m = must(await supabase.from("bell_ledger_entries").select("*").eq("profile_id", who).order("entry_date")) as Row[];
    setSet(b); setPays(p ?? []); setManual(m ?? []);
    setDraft({ salary: String(b.salary_cents / 100), car: String(b.car_cents / 100), start: b.start_date });
  };
  useEffect(() => { setSet(null); load().catch((e) => setProblem(e.message)); }, [who]);

  const ledger = useMemo(() => {
    if (!set) return null;
    const excluded = new Set<string>(set.excluded ?? []);
    const paid: BellPayment[] = pays.filter((p) => p.status === "paid" && p.paid_on).map((p) => ({
      id: p.id, date: p.paid_on, label: p.label, company: p.company, amount: Number(p.amount), check: p.check_number, counts: !excluded.has(p.id),
    }));
    // Commission payments imported from the old tracker (until the switch from Jobber) count like app payouts.
    manual.filter((m) => m.kind === "commission").forEach((m) => paid.push({
      id: m.id, date: m.entry_date, label: m.note ?? "Commission", company: m.company ?? "", amount: Number(m.amount), check: m.check_number, counts: !excluded.has(m.id),
    }));
    const owed = pays.filter((p) => p.status !== "paid").reduce((t, p) => t + Number(p.amount), 0) + Number(set.tracker_owed_cents ?? 0);
    const man: BellManual[] = manual.filter((m) => m.kind !== "commission").map((m) => ({ id: m.id, date: m.entry_date, kind: m.kind, amount: Number(m.amount), note: m.note }));
    return bellLedger({ salaryCents: Number(set.salary_cents), carCents: Number(set.car_cents), start: set.start_date }, paid, man, iso(new Date()), owed);
  }, [set, pays, manual]);

  if (problem) return <Text style={[s.badge, s.warn]}>{problem}</Text>;
  if (!set || !ledger) return <ActivityIndicator color={theme.primary} />;
  const name = people.find((p) => p.id === who)?.name ?? "";

  const saveSettings = async (patch: { salary?: number; car?: number; start?: string; excluded?: string[] }) => {
    setMsg(null);
    try {
      must(await supabase.rpc("set_bell_ledger", { p_profile: who, p_salary: patch.salary ?? null, p_car: patch.car ?? null, p_start: patch.start ?? null, p_excluded: patch.excluded ?? null }));
      await load();
    } catch (e: any) { setMsg(e.message); }
  };
  const toggle = (id: string) => {
    const ex = new Set<string>(set.excluded ?? []); ex.has(id) ? ex.delete(id) : ex.add(id);
    saveSettings({ excluded: [...ex] });
  };
  const add = async () => {
    const amt = Math.round(parseFloat(form.amount) * 100);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date) || isNaN(amt)) { setMsg("Enter a date (YYYY-MM-DD) and an amount."); return; }
    try {
      must(await supabase.from("bell_ledger_entries").insert({ profile_id: who, kind: form.kind, entry_date: form.date, amount: amt, note: form.note.trim() || null }));
      setForm({ ...form, amount: "", note: "" }); setMsg("Added."); await load();
    } catch (e: any) { setMsg(e.message); }
  };
  const remove = async (id: string) => {
    if (sure !== id) { setSure(id); return; }
    try { must(await supabase.from("bell_ledger_entries").delete().eq("id", id)); setSure(null); await load(); } catch (e: any) { setMsg(e.message); }
  };
  const ahead = ledger.balance >= 0;

  return (
    <View style={{ maxWidth: 1000 }}>
      <Text style={s.title}>Bell Landscape</Text>
      <Text style={s.muted}>
        {name}'s payback ledger. Bell Landscape pays the salary and car payment; Capital and FiveSTAR commissions pay it back one quarter at a time.
        Whatever is ahead at the end of a quarter is the quarterly bonus; a shortfall carries into the next quarter. Only {name.split(" ")[0]} and Tim can see this page.
      </Text>
      {set.tracker_synced_at && (
        <Text style={[s.badge, s.info]}>
          Commission payments come from the old commission tracker until the switch from Jobber (last imported {new Date(set.tracker_synced_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}). Mark payments paid there for now.
        </Text>
      )}
      {people.length > 1 && (
        <View style={[s.rowWrap, { gap: 6, marginTop: 8 }]}>
          {people.map((p) => <Pressable key={p.id} onPress={() => setWho(p.id)} style={[s.chip, who === p.id && s.chipOn]}><Text style={[s.chipText, who === p.id && s.chipTextOn]}>{p.name}</Text></Pressable>)}
        </View>
      )}

      <View style={[s.statRow, { flexWrap: "wrap" }]}>
        <View style={[s.hero, { flex: 1.2, minWidth: 220, marginBottom: 0 }]}>
          <Text style={s.heroLabel}>{ahead ? "Ahead (bonus so far)" : "Left to pay back"}</Text>
          <Text style={s.heroValue} numberOfLines={1} adjustsFontSizeToFit>{money(Math.abs(ledger.balance))}</Text>
          <Text style={s.heroSub}>after this quarter's salary + car</Text>
        </View>
        <Stat s={s} label="Commissions owed now" value={money(ledger.owedNow)} sub="earned, not paid yet" />
        <Stat s={s} label="Salary + car this quarter" value={money(ledger.thisQuarterCharge)} />
        <Stat s={s} label="Projected bonus at quarter end" value={money(Math.max(0, ledger.projected))} sub={ledger.projected < 0 ? `${money(-ledger.projected)} short` : undefined} good={ledger.projected > 0} />
      </View>

      <View style={s.card}>
        <Text style={s.cardTitle}>Settings</Text>
        <View style={[s.rowWrap, { gap: 10, alignItems: "flex-end" }]}>
          <Field s={s} label="Salary / month ($)" value={draft.salary} onChange={(v) => setDraft({ ...draft, salary: v })} onDone={() => { const v = parseFloat(draft.salary); if (!isNaN(v) && v >= 0) saveSettings({ salary: Math.round(v * 100) }); }} />
          <Field s={s} label="Car payment / month ($)" value={draft.car} onChange={(v) => setDraft({ ...draft, car: v })} onDone={() => { const v = parseFloat(draft.car); if (!isNaN(v) && v >= 0) saveSettings({ car: Math.round(v * 100) }); }} />
          <Field s={s} label="Start date" value={draft.start} onChange={(v) => setDraft({ ...draft, start: v })} onDone={() => { if (/^\d{4}-\d{2}-\d{2}$/.test(draft.start)) saveSettings({ start: draft.start }); }} />
        </View>
      </View>

      <Text style={[s.cardTitle, { marginTop: 18 }]}>By quarter</Text>
      {narrow ? ledger.quarters.map((q) => (
        <View key={q.quarter} style={[s.card, { marginTop: 8 }]}>
          <View style={s.titleRow}><Text style={[s.tdStrong, { flex: 1 }]}>{q.label}{q.current ? " (now)" : ""}</Text><Text style={[s.tdStrong, { color: q.endBalance < 0 ? theme.warn.fg : theme.good.fg }]}>{paren(q.endBalance)}</Text></View>
          <Text style={s.tdMuted}>Salary + car {money(q.charged)} · paid back {money(q.paidBack)}{q.bonusPaid ? ` · bonus paid ${money(q.bonusPaid)}` : ""}</Text>
          {q.current ? <Text style={s.td}>Quarter end: {ledger.projected < 0 ? `${paren(ledger.projected)} short` : `${money(ledger.projected)} bonus`}</Text> : q.note === "bonus due" ? <Text style={s.td}>{money(q.endBalance)} bonus due</Text> : null}
        </View>
      )) : (
      <View style={s.table}>
        <View style={[s.tr, s.thRow]}>
          <Text style={[s.th, { flex: 1.3 }]}>Quarter</Text><Text style={[s.th, cell]}>Salary + car</Text><Text style={[s.th, cell]}>Paid back</Text>
          <Text style={[s.th, cell]}>Bonus paid</Text><Text style={[s.th, cell]}>Balance</Text><Text style={[s.th, cell]}>Quarter end</Text>
        </View>
        {ledger.quarters.map((q) => (
          <View key={q.quarter} style={s.tr}>
            <Text style={[q.current ? s.tdStrong : s.td, { flex: 1.3 }]}>{q.label}{q.current ? " (now)" : ""}</Text>
            <Text style={[s.td, cell]}>{money(q.charged)}</Text>
            <Text style={[s.td, cell]}>{money(q.paidBack)}</Text>
            <Text style={[s.td, cell]}>{q.bonusPaid ? money(q.bonusPaid) : "–"}</Text>
            <Text style={[s.td, cell, { color: q.endBalance < 0 ? theme.warn.fg : theme.good.fg }]}>{paren(q.endBalance)}</Text>
            <Text style={[s.td, cell]}>{q.current ? (ledger.projected < 0 ? `${paren(ledger.projected)} short` : `${money(ledger.projected)} bonus`) : q.note === "bonus due" ? `${money(q.endBalance)} bonus due` : "–"}</Text>
          </View>
        ))}
      </View>)}
      <Text style={[s.statLabel, { marginTop: 6 }]}>The whole quarter of salary and car payment comes off on the first day of the quarter. "Projected" adds commissions earned but not paid yet; jobs still in progress aren't counted.</Text>

      <Text style={[s.cardTitle, { marginTop: 18 }]}>By check</Text>
      <View style={s.table}>
        <View style={[s.tr, s.thRow]}><Text style={[s.th, { flex: 1 }]}>Check #</Text><Text style={[s.th, { flex: 1.4 }]}>From</Text>{!narrow && <><Text style={[s.th, cell]}>First payment</Text><Text style={[s.th, cell]}>Payments</Text></>}<Text style={[s.th, cell]}>Total</Text></View>
        {ledger.checks.map((c) => (
          <View key={c.check || "none"} style={s.tr}>
            <Text style={[c.check ? s.td : s.tdMuted, { flex: 1 }]}>{c.check || "No check # yet"}</Text>
            <Text style={[s.td, { flex: 1.4 }]}>{c.companies.join(", ")}</Text>
            {!narrow && <><Text style={[s.td, cell]}>{short(c.firstDate)}</Text><Text style={[s.td, cell]}>{c.count}</Text></>}<Text style={[s.td, cell]}>{money(c.total)}</Text>
          </View>
        ))}
        {ledger.checks.length === 0 && <View style={s.tr}><Text style={s.tdMuted}>No payments yet.</Text></View>}
      </View>

      <Text style={[s.cardTitle, { marginTop: 18 }]}>Ledger</Text>
      <Text style={s.statLabel}>Commission payments come in on the day they were marked received (or paid). Untick one if it shouldn't count toward Bell Landscape. Check numbers come from the payout.</Text>
      <View style={[s.table, { marginTop: 6 }]}>
        {!narrow && <View style={[s.tr, s.thRow]}><Text style={[s.th, { width: 70 }]}>Date</Text><Text style={[s.th, { flex: 2.4 }]}>What</Text><Text style={[s.th, { width: 70 }]}>Check</Text><Text style={[s.th, cell]}>Amount</Text><Text style={[s.th, cell]}>Balance</Text><Text style={[s.th, { width: 80 }]} /></View>}
        {ledger.rows.slice().reverse().map((r) => narrow ? (
          <View key={r.id} style={[s.tr, { flexDirection: "column", alignItems: "stretch", gap: 2 }, !r.counts && { opacity: 0.5 }]}>
            <View style={s.titleRow}>
              <Text style={[s.tdStrong, { flex: 1 }]}>{short(r.date)} · {KIND[r.kind]}</Text>
              <Text style={[s.tdStrong, { color: r.amount < 0 ? theme.warn.fg : theme.good.fg }]}>{money(r.amount)}</Text>
            </View>
            <Text style={s.td}>{r.label}</Text>
            {r.company || r.check ? <Text style={s.tdMuted}>{[r.company, r.check ? `check ${r.check}` : ""].filter(Boolean).join(" · ")}</Text> : null}
            <View style={s.titleRow}>
              <Text style={[s.tdMuted, { flex: 1 }]}>Balance {r.counts ? money(r.balance) : "–"}</Text>
              {r.kind === "pay" && <Pressable onPress={() => toggle(r.id)}><Text style={s.link}>{r.counts ? "✓ counts" : "doesn't count"}</Text></Pressable>}
              {r.manual && <Pressable onPress={() => remove(r.id)}><Text style={[s.link, { color: theme.warn.fg }]}>{sure === r.id ? "Sure?" : "Remove"}</Text></Pressable>}
            </View>
          </View>
        ) : (
          <View key={r.id} style={[s.tr, !r.counts && { opacity: 0.5 }]}>
            <Text style={[s.td, { width: 70 }]}>{short(r.date)}</Text>
            <View style={{ flex: 2.4 }}>
              <Text style={s.td}><Text style={{ fontWeight: "700" }}>{KIND[r.kind]}</Text>  {r.label}</Text>
              {r.company ? <Text style={s.tdMuted}>{r.company}</Text> : null}
            </View>
            <Text style={[s.td, { width: 70 }]}>{r.kind === "pay" ? r.check || "–" : ""}</Text>
            <Text style={[s.td, cell, { color: r.amount < 0 ? theme.warn.fg : theme.good.fg }]}>{money(r.amount)}</Text>
            <Text style={[s.td, cell]}>{r.counts ? money(r.balance) : "–"}</Text>
            <View style={{ width: 80 }}>
              {r.kind === "pay" && <Pressable onPress={() => toggle(r.id)}><Text style={s.link}>{r.counts ? "✓ counts" : "doesn't count"}</Text></Pressable>}
              {r.manual && <Pressable onPress={() => remove(r.id)}><Text style={[s.link, { color: theme.warn.fg }]}>{sure === r.id ? "Sure?" : "Remove"}</Text></Pressable>}
            </View>
          </View>
        ))}
        {ledger.rows.length === 0 && <View style={s.tr}><Text style={s.tdMuted}>Nothing yet.</Text></View>}
      </View>

      <View style={s.card}>
        <Text style={s.cardTitle}>Add a bonus check or a correction</Text>
        <View style={[s.rowWrap, { gap: 6 }]}>
          {(["bonus", "adjust"] as const).map((k) => (
            <Pressable key={k} onPress={() => setForm({ ...form, kind: k })} style={[s.chip, form.kind === k && s.chipOn]}>
              <Text style={[s.chipText, form.kind === k && s.chipTextOn]}>{k === "bonus" ? "Bonus check paid" : "Other / correction"}</Text>
            </Pressable>
          ))}
        </View>
        <View style={[s.rowWrap, { gap: 10, marginTop: 8 }]}>
          <Field s={s} label="Date" value={form.date} onChange={(v) => setForm({ ...form, date: v })} />
          <Field s={s} label="Amount ($)" value={form.amount} onChange={(v) => setForm({ ...form, amount: v })} />
          <Field s={s} label="Note (optional)" value={form.note} onChange={(v) => setForm({ ...form, note: v })} wide />
        </View>
        <Pressable onPress={add} style={[s.button, { alignSelf: "flex-start", marginTop: 10 }]}><Text style={s.buttonText}>Add</Text></Pressable>
        <Text style={s.statLabel}>A correction adds to what's been paid back (for example a Bell Landscape job Tim paid on); use a minus amount for an extra payment Bell Landscape made.</Text>
        {msg && <Text style={[s.badge, msg === "Added." ? s.good : s.warn]}>{msg}</Text>}
      </View>
    </View>
  );
}

const cell = { flex: 1, textAlign: "right" as const };

function Stat({ s, label, value, sub, good }: { s: S; label: string; value: string; sub?: string; good?: boolean }) {
  const theme = useTheme();
  return (
    <View style={[s.stat, { minWidth: 160 }]}>
      <Text style={s.statLabel}>{label}</Text>
      <Text style={[s.statValue, good && { color: theme.good.fg }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      {sub ? <Text style={s.statLabel}>{sub}</Text> : null}
    </View>
  );
}

function Field({ s, label, value, onChange, onDone, wide }: { s: S; label: string; value: string; onChange: (v: string) => void; onDone?: () => void; wide?: boolean }) {
  const theme = useTheme();
  return (
    <View style={{ minWidth: wide ? 240 : 150, flex: wide ? 2 : 1 }}>
      <Text style={s.statLabel}>{label}</Text>
      <TextInput style={s.input} value={value} onChangeText={onChange} onBlur={onDone} onSubmitEditing={onDone} placeholderTextColor={theme.textMuted} />
    </View>
  );
}
