// Team page (admins): what the California contract needs from the company, salespeople's HIS registrations, and the
// fixed notice wording (versioned; each version stays "not verified" until checked word for word against the statute).
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import type { S } from "./styles";
import { useTheme } from "./theme";
import { supabase } from "./supabase";
import { COMPANIES, type CompanySlug } from "./sampleData";

type Row = Record<string, any>;
const must = <T,>(r: { data: T; error: any }): T => { if (r.error) throw new Error(r.error.message); return r.data; };

export function ContractSettings({ s, company, isAdmin }: { s: S; company: CompanySlug; isAdmin: boolean }) {
  if (!isAdmin) return null;
  return (
    <>
      <CompanyContractInfo s={s} company={company} />
      <HisRegistrations s={s} company={company} />
      <LegalWording s={s} />
    </>
  );
}

const FIELDS: [string, string, string][] = [
  ["legal_name", "Legal business name on the contract", "e.g. FiveSTAR Landscape Design, Inc."],
  ["address", "Business address", "Street, city, CA ZIP"],
  ["cancel_email", "Email for cancellation notices (AB 1327)", "office@…"],
  ["license_classes", "License classification(s)", "e.g. C-27 Landscaping"],
  ["cgl_insurer", "Liability insurance company", "Insurer name"],
  ["cgl_phone", "Insurance company phone", "800-…"],
];

function CompanyContractInfo({ s, company }: { s: S; company: CompanySlug }) {
  const theme = useTheme();
  const [row, setRow] = useState<Row | null>(null);
  const [msg, setMsg] = useState<{ t: string; bad: boolean } | null>(null);
  useEffect(() => {
    setRow(null);
    (async () => {
      try { setRow(must(await supabase.from("companies").select("id, legal_name, address, cancel_email, license_classes, cgl_insurer, cgl_phone, has_employees").eq("slug", company).single()) as Row); }
      catch (e: any) { setMsg({ t: e.message, bad: true }); }
    })();
  }, [company]);
  if (!row) return <ActivityIndicator color={theme.primary} />;
  const save = async () => {
    setMsg(null);
    try { must(await supabase.rpc("set_company_contract_info", { p_company: row.id, p: row })); setMsg({ t: "Saved", bad: false }); }
    catch (e: any) { setMsg({ t: e.message, bad: true }); }
  };
  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>Contract details for {COMPANIES[company].name}</Text>
      <Text style={s.muted}>Printed on every client contract. Required before a quote can be sent for signature or sold.</Text>
      {FIELDS.map(([k, label, ph]) => (
        <View key={k} style={{ marginTop: 8 }}>
          <Text style={s.statLabel}>{label}</Text>
          <TextInput style={s.input} value={row[k] ?? ""} placeholder={ph} placeholderTextColor={theme.textMuted} onChangeText={(v) => setRow({ ...row, [k]: v })} />
        </View>
      ))}
      <Pressable onPress={() => setRow({ ...row, has_employees: !row.has_employees })} style={[s.chip, { marginTop: 10, alignSelf: "flex-start" }, row.has_employees && s.chipOn]}>
        <Text style={[s.chipText, row.has_employees && s.chipTextOn]}>{row.has_employees ? "Has employees: carries workers' comp" : "No employees (exempt from workers' comp)"}</Text>
      </Pressable>
      <Pressable onPress={save} style={[s.button, { marginTop: 10, alignSelf: "flex-start" }]}><Text style={s.buttonText}>Save contract details</Text></Pressable>
      {msg && <Text style={[s.badge, msg.bad ? s.warn : s.good]}>{msg.t}</Text>}
    </View>
  );
}

function HisRegistrations({ s, company }: { s: S; company: CompanySlug }) {
  const theme = useTheme();
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [people, setPeople] = useState<{ id: string; name: string; number: string; expires: string; exempt: boolean }[] | null>(null);
  const [msg, setMsg] = useState<{ t: string; bad: boolean } | null>(null);
  const load = async () => {
    const c = must(await supabase.from("companies").select("id").eq("slug", company).single()) as Row;
    setCompanyId(c.id);
    const ms = must(await supabase.from("memberships").select("profile_id, profile:profiles(full_name, active)").eq("company_id", c.id).eq("role", "salesperson")) as Row[];
    const regs = must(await supabase.from("his_registrations").select("*").eq("company_id", c.id)) as Row[];
    setPeople(ms.filter((m) => m.profile?.active).map((m) => {
      const r = regs.find((x) => x.profile_id === m.profile_id);
      return { id: m.profile_id, name: m.profile.full_name, number: r?.number ?? "", expires: r?.expires_on ?? "", exempt: !!r?.exempt };
    }).sort((a, b) => a.name.localeCompare(b.name)));
  };
  useEffect(() => { setPeople(null); load().catch((e) => setMsg({ t: e.message, bad: true })); }, [company]);
  if (!people) return <ActivityIndicator color={theme.primary} />;
  const save = async (p: (typeof people)[number]) => {
    setMsg(null);
    try {
      must(await supabase.rpc("set_his_registration", { p_profile: p.id, p_company: companyId, p_number: p.number, p_expires: /^\d{4}-\d{2}-\d{2}$/.test(p.expires) ? p.expires : null, p_exempt: p.exempt }));
      setMsg({ t: `Saved ${p.name}`, bad: false });
    } catch (e: any) { setMsg({ t: e.message, bad: true }); }
  };
  const set = (i: number, patch: Partial<(typeof people)[number]>) => setPeople(people.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>Home improvement salesperson (HIS) registrations · {COMPANIES[company].name}</Text>
      <Text style={s.muted}>The law requires a separate CSLB registration for each company a person sells for (Mark needs one for each). Officers listed on the license are exempt. A quote can't be signed or sold until its salesperson is covered.</Text>
      {people.map((p, i) => (
        <View key={p.id} style={[s.row, { alignItems: "center", marginTop: 8, flexWrap: "wrap" }]}>
          <Text style={[s.body1, { width: 130 }]}>{p.name}</Text>
          <TextInput style={[s.input, { flex: 1, minWidth: 110 }]} editable={!p.exempt} value={p.exempt ? "" : p.number} placeholder="HIS number" placeholderTextColor={theme.textMuted} onChangeText={(v) => set(i, { number: v })} />
          <TextInput style={[s.input, { flex: 1, minWidth: 110 }]} editable={!p.exempt} value={p.exempt ? "" : p.expires} placeholder="Expires YYYY-MM-DD" placeholderTextColor={theme.textMuted} onChangeText={(v) => set(i, { expires: v })} />
          <Pressable onPress={() => set(i, { exempt: !p.exempt })} style={[s.chip, p.exempt && s.chipOn]}><Text style={[s.chipText, p.exempt && s.chipTextOn]}>Officer (exempt)</Text></Pressable>
          <Pressable onPress={() => save(p)}><Text style={s.link}>Save</Text></Pressable>
        </View>
      ))}
      {people.length === 0 && <Text style={s.muted}>No salespeople at this company.</Text>}
      {msg && <Text style={[s.badge, msg.bad ? s.warn : s.good]}>{msg.t}</Text>}
    </View>
  );
}

function LegalWording({ s }: { s: S }) {
  const theme = useTheme();
  const [texts, setTexts] = useState<Row[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ title: string; body: string; source: string }>({ title: "", body: "", source: "" });
  const [msg, setMsg] = useState<{ t: string; bad: boolean } | null>(null);
  const load = async () => {
    const all = must(await supabase.from("legal_texts").select("key, lang, version, title, body, source, verified_at").eq("lang", "en").order("version", { ascending: false })) as Row[];
    const latest = new Map<string, Row>(); all.forEach((r) => { if (!latest.has(r.key)) latest.set(r.key, r); });
    setTexts([...latest.values()]);
  };
  useEffect(() => { load().catch((e) => setMsg({ t: e.message, bad: true })); }, []);
  if (!texts) return <ActivityIndicator color={theme.primary} />;
  const unverified = texts.filter((t) => !t.verified_at).length;
  const save = async (key: string, verified: boolean) => {
    setMsg(null);
    try {
      must(await supabase.rpc("save_legal_text", { p_key: key, p_lang: "en", p_title: edit.title, p_body: edit.body, p_verified: verified, p_source: edit.source || null }));
      await load(); setMsg({ t: verified ? "Saved and marked verified" : "Saved", bad: false });
    } catch (e: any) { setMsg({ t: e.message, bad: true }); }
  };
  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>Contract wording (California notices)</Text>
      <Text style={s.muted}>
        These notices must match the law word for word (B&P 7159, Civil Code 1689.7, SB 517). The starting text was put together from research and has not been
        checked against the official statute. Have it checked (CSLB Law Book or leginfo.legislature.ca.gov, ideally by your attorney), fix any differences, then mark each one verified.
        Placeholders in braces, like {"{company}"} or {"{cancel_by}"}, are filled in automatically.
      </Text>
      {unverified > 0 && <Text style={[s.badge, s.warn]}>{unverified} of {texts.length} not verified yet</Text>}
      {texts.map((t) => (
        <View key={t.key} style={{ borderTopWidth: 1, borderTopColor: theme.border, marginTop: 10, paddingTop: 10 }}>
          <Pressable onPress={() => { setOpen(open === t.key ? null : t.key); setEdit({ title: t.title, body: t.body, source: t.source ?? "" }); }} style={s.titleRow}>
            <Text style={[s.body1, { flex: 1, fontWeight: "700" }]}>{t.title} <Text style={s.muted}>v{t.version}</Text></Text>
            <Text style={[s.badge, { marginTop: 0 }, t.verified_at ? s.good : s.warn]}>{t.verified_at ? "Verified" : "Not verified"}</Text>
          </Pressable>
          {open === t.key && (
            <View style={{ marginTop: 8 }}>
              <TextInput style={s.input} value={edit.title} onChangeText={(v) => setEdit({ ...edit, title: v })} />
              <TextInput style={[s.input, { minHeight: 220, marginTop: 6 }]} multiline value={edit.body} onChangeText={(v) => setEdit({ ...edit, body: v })} />
              <TextInput style={[s.input, { marginTop: 6 }]} value={edit.source} placeholder="Source checked (e.g. B&P 7159(e)(4), 2026 Law Book p. 112)" placeholderTextColor={theme.textMuted} onChangeText={(v) => setEdit({ ...edit, source: v })} />
              <View style={[s.rowWrap, { gap: 8, marginTop: 8 }]}>
                <Pressable onPress={() => save(t.key, true)} style={s.button}><Text style={s.buttonText}>Checked word for word: mark verified</Text></Pressable>
                <Pressable onPress={() => save(t.key, false)} style={s.buttonGhost}><Text style={s.buttonGhostText}>Save without verifying</Text></Pressable>
              </View>
              <Text style={s.statLabel}>Changing the text saves a new version; signed contracts keep the version they were signed with in their record.</Text>
            </View>
          )}
        </View>
      ))}
      {msg && <Text style={[s.badge, msg.bad ? s.warn : s.good]}>{msg.t}</Text>}
    </View>
  );
}
