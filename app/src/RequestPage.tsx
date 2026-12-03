// Public request form: /request/fivestar or /request/capital. No login. Embeddable on each company's website.
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { supabase } from "./supabase";
import { makeTheme, ThemeContext } from "./theme";
import { makeStyles } from "./styles";
import { LEAD_SOURCES } from "./leadsData";
import { SUPABASE_PUBLISHABLE_KEY } from "./config";
import type { S } from "./styles";

export function RequestPage({ company }: { company: string }) {
  const [info, setInfo] = useState<Record<string, any> | null>(null);
  const [f, setF] = useState({ name: "", phone: "", email: "", address: "", services: "", website: "" });
  const [source, setSource] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  useEffect(() => { supabase.rpc("get_request_page", { p_company: company }).then(({ data, error }) => setInfo(error ? { error: error.message } : data)); }, [company]);
  const theme = useMemo(() => makeTheme(info?.slug === "capital" ? "capital" : "fivestar", false), [info?.slug]);
  const s = useMemo(() => makeStyles(theme), [theme]);
  if (!info) return <View style={s.center}><ActivityIndicator color={theme.primary} /></View>;
  if (info.error) return <View style={s.center}><Text style={s.body1}>{info.error}</Text></View>;

  const send = async () => {
    setProblem(null); setBusy(true);
    const { error } = await supabase.rpc("submit_request", { p_company: company, p: { ...f, source } });
    setBusy(false);
    if (error) setProblem(error.message); else setDone(true);
  };
  const input = (k: keyof typeof f, placeholder: string, extra: object = {}) => (
    <TextInput style={[s.input, { flex: 0, marginTop: 10 }]} value={f[k]} onChangeText={(v) => setF({ ...f, [k]: v })} placeholder={placeholder} placeholderTextColor={theme.textMuted} {...extra} />
  );
  return (
    <ThemeContext.Provider value={theme}>
      <ScrollView style={{ backgroundColor: theme.bg }} contentContainerStyle={{ padding: 16, maxWidth: 640, width: "100%", alignSelf: "center" }}>
        <View style={s.brandBlock}>
          <Text style={s.brandName}>{info.company}</Text>
          <Text style={s.brandSub}>CSLB #{info.cslb_license}{info.phone ? ` · ${info.phone}` : ""}</Text>
        </View>
        {done ? (
          <View style={[s.card, { borderColor: theme.primary }]}>
            <Text style={s.cardTitle}>✓ Thanks, we got your request</Text>
            <Text style={s.body1}>A designer from {info.company} will call you soon, usually within one business day.{info.phone ? ` If it's urgent, call ${info.phone}.` : ""}</Text>
          </View>
        ) : (
          <View style={s.card}>
            <Text style={s.title}>Request a free consultation</Text>
            <Text style={s.muted}>Tell us about your yard and we'll set up a time to meet.</Text>
            {input("name", "Your name")}
            {input("phone", "Phone", { keyboardType: "phone-pad" })}
            {input("email", "Email", { keyboardType: "email-address", autoCapitalize: "none" })}
            {input("address", "Project address (street, city)")}
            <TextInput style={[s.input, { flex: 0, marginTop: 10, minHeight: 90 }]} multiline value={f.services} onChangeText={(v) => setF({ ...f, services: v })}
              placeholder="What would you like done? (patio, turf, plants, lighting, full backyard…)" placeholderTextColor={theme.textMuted} />
            {/* Hidden from people; bots fill it in and get dropped. */}
            <View style={{ position: "absolute", left: -10000, width: 1, height: 1, overflow: "hidden" }}>
              <TextInput value={f.website} onChangeText={(v) => setF({ ...f, website: v })} placeholder="Website" />
            </View>
            <Text style={[s.statLabel, { marginTop: 12 }]}>How did you hear about us? (optional)</Text>
            <View style={s.rowWrap}>
              {LEAD_SOURCES.filter((x) => x !== "Company website").map((x) => (
                <Pressable key={x} onPress={() => setSource(x)} style={[s.chip, { marginTop: 6 }, source === x && s.chipOn]}>
                  <Text style={[s.chipText, source === x && s.chipTextOn]}>{x}</Text>
                </Pressable>
              ))}
            </View>
            {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
            <Pressable style={[s.button, busy && { opacity: 0.6 }]} disabled={busy} onPress={send}>
              <Text style={s.buttonText}>{busy ? "Sending…" : "Send request"}</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>
    </ThemeContext.Provider>
  );
}

const ENDPOINT = "https://vthbsuwaeapizefqipjp.supabase.co/rest/v1/rpc/submit_request";

/** Admin card on the Leads page: the website form link and the AI receptionist hookup. */
export function IntakeSetup({ s, company, companyId }: { s: S; company: string; companyId: string }) {
  const [key, setKey] = useState<string | null>(null);
  const [show, setShow] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    supabase.from("intake_keys").select("key").eq("company_id", companyId).maybeSingle().then(({ data }) => setKey(data?.key ?? null));
  }, [companyId]);
  const formUrl = `https://fivestarcapital.vercel.app/request/${company}`;
  const rotate = async () => {
    const { data, error } = await supabase.rpc("rotate_intake_key", { p_company: companyId });
    if (error) setProblem(error.message); else setKey(data as string);
  };
  return (
    <View style={[s.card, { marginTop: 16 }]}>
      <Text style={s.cardTitle}>Website form & AI receptionist</Text>
      <Text style={s.muted}>New requests become leads here, go to the client's previous salesperson if they've worked with us, otherwise the next one in the rotation, who gets a "call them" task.</Text>
      <Text style={[s.statLabel, { marginTop: 8 }]}>Website request form (link it from the website, or embed it):</Text>
      <Text selectable style={[s.prop, { fontSize: 12 }]}>{formUrl}</Text>
      <Text selectable style={[s.prop, { fontSize: 11 }]}>{`<iframe src="${formUrl}" style="width:100%;height:900px;border:0"></iframe>`}</Text>
      <Pressable onPress={() => setShow(!show)}><Text style={[s.link, { marginTop: 8 }]}>{show ? "Hide receptionist setup" : "AI receptionist setup"}</Text></Pressable>
      {show && (
        <View style={{ marginTop: 6 }}>
          <Text style={s.statLabel}>Have the receptionist send a POST request (instead of creating a Jobber request):</Text>
          <Text selectable style={[s.prop, { fontSize: 11 }]}>{`POST ${ENDPOINT}
Headers: apikey: ${SUPABASE_PUBLISHABLE_KEY}
         Content-Type: application/json
Body: {"p_company": "${company}", "p_key": "${key ?? "…"}",
       "p": {"name": "...", "phone": "...", "email": "...", "address": "...",
             "services": "what they want", "source": "Google", "notes": "call summary"}}`}</Text>
          <Text style={s.statLabel}>The key is secret: anyone with it can add leads without the website's limits.</Text>
          <Pressable onPress={rotate}><Text style={[s.link, { marginTop: 6 }]}>Make a new key (the old one stops working)</Text></Pressable>
          {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
        </View>
      )}
    </View>
  );
}

/** Shows IntakeSetup to admins only. */
export function AdminIntake({ s, company }: { s: S; company: string }) {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    setId(null);
    supabase.rpc("is_admin").then(async ({ data }) => {
      if (!data) return;
      const r = await supabase.from("companies").select("id").eq("slug", company).single();
      if (r.data) setId(r.data.id);
    });
  }, [company]);
  return id ? <IntakeSetup s={s} company={company} companyId={id} /> : null;
}
