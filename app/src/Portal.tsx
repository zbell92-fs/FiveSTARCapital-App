// Client portal. Public page /portal/<token> (no login, PRICE only), and the staff box that shares the links.
// Round 2 (portal plan): "Your turn" card, money strip (original / change orders / revised / invoiced / paid / balance),
// English / Español toggle (contract wording stays English), print / save as PDF, per-person labelled and read-only
// links, and staff "Preview as client" (?preview=1: doesn't count as the client opening it).
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Image, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { formatUSD } from "@fsc/core";
import { supabase } from "./supabase";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./config";
import { makeTheme, ThemeContext, useTheme } from "./theme";
import { makeStyles, type S } from "./styles";

type Row = Record<string, any>;
type Lang = "en" | "es";
export const portalUrl = (token: string) => `https://fivestarcapital.vercel.app/portal/${token}`;
const signUrl = (token: string, lang: Lang) => `https://fivestarcapital.vercel.app/sign/${token}${lang === "es" ? "?lang=es" : ""}`;

const T = {
  en: {
    loc: "en-US", yourProject: "Your project", yourTurn: "Your turn", nothing: "Nothing needed from you right now",
    signCo: (n: number, t: string) => `Sign change order ${n}: ${t}`, signDone: "Sign off on the final walkthrough", sign: "Review & sign",
    payNow: (n: string) => `Payment due: ${n}`, callToPay: (ph?: string) => `Call the office${ph ? ` (${ph})` : ""} to pay by check, card or bank transfer.`,
    pmWillSend: "Your PM will send the link",
    next: {
      quoting: "We're finishing your design and quote.", sold: "Next: your job walk and start date. Your PM will reach out.",
      job_walk: "Next: the job walk with your PM and crew.", scheduled: "Next: work starts on the date below.",
      in_progress: "Work is under way. Your PM will keep you posted.", punch_list: "Final touches are being finished.",
      complete: "Your project is complete. Enjoy it!", warranty: "Your project is complete and under warranty.", cancelled: "This project was cancelled.",
    } as Record<string, string>,
    stage: {
      quoting: "Designing your project", sold: "Sold: getting you scheduled", job_walk: "Job walk", scheduled: "Scheduled",
      in_progress: "Work in progress", punch_list: "Final touches", complete: "Complete", warranty: "Complete (under warranty)", cancelled: "Cancelled",
    } as Record<string, string>,
    money: "Your money", original: "Original contract", cos: "Signed change orders", revised: "Contract now", invoiced: "Billed so far",
    paid: "Paid", balance: "Balance", pendingCos: (n: number, t: string) => `${n} change order${n > 1 ? "s" : ""} waiting for your signature (${t}), not included yet`,
    nextPay: "Next payment", allPaid: "All paid. Thank you!", dueNow: "Due now", dueWhen: "Due when this stage is done",
    halves: (h: string) => `Half at signing (${h}), half when the work is done`,
    team: "Your team", pm: "Project manager", sales: "Designer / sales", office: "Office",
    schedule: "Schedule", scheduleNote: "Dates can move with weather and inspections. Your PM will keep you posted.",
    payments: "Payments", paidTick: "Paid ✓", due: "Due", upcoming: "Upcoming", received: (d: string, m: string) => `Received ${d} · ${m}`,
    method: { check: "Check", ach: "Bank transfer", card: "Card", financing_wells_fargo: "Wells Fargo financing", financing_regions: "Regions financing", other: "Payment" } as Record<string, string>,
    contract: "Your contract", contractTotal: "Contract", englishOnly: "",
    signedCos: "Signed change orders", signedOn: (d: string) => `signed ${d}`, punch: "Punch list", youAdded: " (you added)",
    warranty: "Warranty", soft: (d: string) => `Plants and softscape: through ${d}`, hard: (d: string) => `Hardscape, irrigation and lighting: through ${d}`,
    photos: "Photos", readWarranty: "Read the full warranty", ourWarranty: "Our warranty", terms: "Contract terms", print: "Print / save as PDF",
    ask: "Questions or requests", msgPm: "Message my PM", addPunch: "Add to punch list", warrantySvc: "Warranty service",
    cats: [["softscape", "Plants / softscape"], ["hardscape", "Hardscape"], ["underground", "Irrigation / lighting"]] as [string, string][],
    phPunch: "What needs a touch-up?", phWarranty: "What's wrong, and where?", phMsg: "Your message", send: "Send", sending: "Sending…",
    sentOk: "Sent. We'll get back to you soon.", youSent: "What you've sent us", kinds: { punch: "Punch item", warranty: "Warranty", message: "Message" } as Record<string, string>,
    readOnly: "This link is for viewing. To send a request, call the office.", preview: "Preview: this is what the client sees. Opening it here isn't counted as the client opening it.",
  },
  es: {
    loc: "es-US", yourProject: "Su proyecto", yourTurn: "Le toca a usted", nothing: "Por ahora no necesitamos nada de usted",
    signCo: (n: number, t: string) => `Firmar la orden de cambio ${n}: ${t}`, signDone: "Firmar la revisión final", sign: "Revisar y firmar",
    payNow: (n: string) => `Pago pendiente: ${n}`, callToPay: (ph?: string) => `Llame a la oficina${ph ? ` (${ph})` : ""} para pagar con cheque, tarjeta o transferencia.`,
    pmWillSend: "Su PM le mandará el enlace",
    next: {
      quoting: "Estamos terminando su diseño y cotización.", sold: "Siguiente: la visita al sitio y la fecha de inicio. Su PM se comunicará con usted.",
      job_walk: "Siguiente: la visita al sitio con su PM y el equipo.", scheduled: "Siguiente: el trabajo empieza en la fecha de abajo.",
      in_progress: "El trabajo está en marcha. Su PM le mantendrá informado.", punch_list: "Se están terminando los últimos detalles.",
      complete: "Su proyecto está terminado. ¡Que lo disfrute!", warranty: "Su proyecto está terminado y bajo garantía.", cancelled: "Este proyecto fue cancelado.",
    } as Record<string, string>,
    stage: {
      quoting: "Diseñando su proyecto", sold: "Vendido: programando su trabajo", job_walk: "Visita al sitio", scheduled: "Programado",
      in_progress: "Trabajo en progreso", punch_list: "Últimos detalles", complete: "Terminado", warranty: "Terminado (con garantía)", cancelled: "Cancelado",
    } as Record<string, string>,
    money: "Su dinero", original: "Contrato original", cos: "Órdenes de cambio firmadas", revised: "Contrato actual", invoiced: "Facturado hasta ahora",
    paid: "Pagado", balance: "Saldo", pendingCos: (n: number, t: string) => `${n} orden${n > 1 ? "es" : ""} de cambio esperando su firma (${t}), todavía no incluida${n > 1 ? "s" : ""}`,
    nextPay: "Próximo pago", allPaid: "Todo pagado. ¡Gracias!", dueNow: "Se debe ahora", dueWhen: "Se debe cuando esta etapa esté terminada",
    halves: (h: string) => `La mitad al firmar (${h}), la mitad al terminar el trabajo`,
    team: "Su equipo", pm: "Gerente de proyecto", sales: "Diseño / ventas", office: "Oficina",
    schedule: "Calendario", scheduleNote: "Las fechas pueden cambiar por el clima y las inspecciones. Su PM le mantendrá informado.",
    payments: "Pagos", paidTick: "Pagado ✓", due: "Se debe", upcoming: "Próximo", received: (d: string, m: string) => `Recibido ${d} · ${m}`,
    method: { check: "Cheque", ach: "Transferencia", card: "Tarjeta", financing_wells_fargo: "Financiamiento Wells Fargo", financing_regions: "Financiamiento Regions", other: "Pago" } as Record<string, string>,
    contract: "Su contrato", contractTotal: "Contrato", englishOnly: "Las descripciones del trabajo están en inglés. Si hay alguna diferencia, la versión en inglés es la que vale.",
    signedCos: "Órdenes de cambio firmadas", signedOn: (d: string) => `firmada ${d}`, punch: "Pendientes", youAdded: " (agregado por usted)",
    warranty: "Garantía", soft: (d: string) => `Plantas y jardinería: hasta el ${d}`, hard: (d: string) => `Construcción, riego e iluminación: hasta el ${d}`,
    photos: "Fotos", readWarranty: "Leer la garantía completa", ourWarranty: "Nuestra garantía", terms: "Términos del contrato (en inglés)", print: "Imprimir / guardar PDF",
    ask: "Preguntas o solicitudes", msgPm: "Mensaje a mi PM", addPunch: "Agregar pendiente", warrantySvc: "Servicio de garantía",
    cats: [["softscape", "Plantas / jardinería"], ["hardscape", "Construcción"], ["underground", "Riego / iluminación"]] as [string, string][],
    phPunch: "¿Qué necesita un retoque?", phWarranty: "¿Qué pasa y dónde?", phMsg: "Su mensaje", send: "Enviar", sending: "Enviando…",
    sentOk: "Enviado. Le responderemos pronto.", youSent: "Lo que nos ha enviado", kinds: { punch: "Pendiente", warranty: "Garantía", message: "Mensaje" } as Record<string, string>,
    readOnly: "Este enlace es solo para ver. Para enviar una solicitud, llame a la oficina.", preview: "Vista previa: así lo ve el cliente.",
  },
};
type Tx = (typeof T)["en"];

async function rpc(fn: string, args: Row) {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data;
}
const query = (k: string) => (Platform.OS === "web" && typeof window !== "undefined" ? new URLSearchParams(window.location.search).get(k) : null);

// ------------------------------------------------------------------ public page
export function PortalPage({ token }: { token: string }) {
  const [p, setP] = useState<Row | null>(null);
  const [lang, setLang] = useState<Lang>(() => {
    const q = query("lang");
    if (q === "es" || q === "en") return q;
    return Platform.OS === "web" && (navigator.language ?? "").toLowerCase().startsWith("es") ? "es" : "en";
  });
  const preview = query("preview") === "1";
  const load = useCallback(() => rpc("get_client_portal", { p_token: token, p_preview: preview }).then(setP).catch((e) => setP({ error: e.message })), [token, preview]);
  useEffect(() => { load(); }, [load]);
  const theme = useMemo(() => makeTheme(p?.company_slug === "capital" ? "capital" : "fivestar", false), [p?.company_slug]);
  const s = useMemo(() => makeStyles(theme), [theme]);
  const L = T[lang];
  const day = (d?: string | null) => (d ? new Date(d.length === 10 ? `${d}T12:00:00` : d).toLocaleDateString(L.loc, { month: "short", day: "numeric", year: "numeric" }) : "");

  if (!p) return <View style={s.center}><ActivityIndicator color={theme.primary} /></View>;
  if (p.error) return <View style={s.center}><Text style={[s.body1, { padding: 24, textAlign: "center" }]}>{p.error}</Text></View>;

  const pending = (p.change_orders as Row[]).filter((c) => c.status === "sent");
  const signedCOs = (p.change_orders as Row[]).filter((c) => c.status === "client_signed");
  const sections: [string, Row[]][] = [];
  for (const l of p.scope as Row[]) {
    const last = sections[sections.length - 1];
    if (last && last[0] === l.section) last[1].push(l); else sections.push([l.section, [l]]);
  }
  const nextDue = (p.milestones as Row[]).find((m) => m.status !== "paid");
  const dueNow = (p.milestones as Row[]).filter((m) => m.status === "invoiced");
  const contract = Number(p.contract), cos = Number(p.change_orders_total);
  const firstStart = (p.schedule as Row[]).map((x) => x.start_date).filter(Boolean).sort()[0];

  return (
    <ThemeContext.Provider value={theme}>
      <ScrollView style={{ backgroundColor: theme.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 48, maxWidth: 760, width: "100%", alignSelf: "center" }}>
        {p.preview && <Text style={[s.badge, s.info, { marginBottom: 8 }]}>{L.preview}{p.label ? ` · ${p.label}` : ""}{p.read_only ? " · read only" : ""}</Text>}
        <View style={[s.titleRow, { alignItems: "flex-start" }]}>
          <View style={[s.brandBlock, { flex: 1 }]}>
            <Text style={s.brandName}>{p.company}</Text>
            <Text style={s.brandSub}>CSLB #{p.cslb_license}{p.company_phone ? ` · ${p.company_phone}` : ""}</Text>
          </View>
          <View style={s.row}>
            {(["en", "es"] as Lang[]).map((k) => (
              <Pressable key={k} onPress={() => setLang(k)} style={[s.chip, lang === k && s.chipOn]}>
                <Text style={[s.chipText, lang === k && s.chipTextOn]}>{k === "en" ? "English" : "Español"}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        <Text style={s.eyebrow}>{L.yourProject}</Text>
        <Text style={s.title}>{p.client}</Text>
        <Text style={s.muted}>{p.project}{p.address ? ` · ${p.address}` : ""}</Text>
        <Text style={[s.badge, s.notice, { marginTop: 10 }]}>{L.stage[p.status] ?? p.status}</Text>

        {/* Your turn: what the client has to do now, else what happens next and whose turn it is. */}
        <View style={[s.card, { borderColor: theme.primary, marginTop: 12 }]}>
          <Text style={s.statLabel}>{L.yourTurn}</Text>
          {pending.length === 0 && !p.completion_sign_token && dueNow.length === 0 && (
            <>
              <Text style={s.cardTitle}>{L.nothing}</Text>
              <Text style={s.body1}>{L.next[p.status] ?? ""}{p.status === "scheduled" && firstStart ? ` ${day(firstStart)}` : ""}</Text>
            </>
          )}
          {pending.map((c) => (
            <View key={c.number} style={[s.titleRow, { paddingVertical: 8, gap: 8 }]}>
              <View style={{ flex: 1 }}>
                <Text style={s.body1}>{L.signCo(c.number, c.title)}</Text>
                <Text style={s.money}>{formatUSD(Number(c.total))}</Text>
                {Number(c.total) > 1000000 && <Text style={s.muted}>{L.halves(formatUSD(Math.round(Number(c.total) / 2)))}</Text>}
              </View>
              {c.sign_token && !p.read_only
                ? <Pressable style={[s.button, { marginTop: 0 }]} onPress={() => (globalThis as any).open?.(signUrl(c.sign_token, lang), "_self")}><Text style={s.buttonText}>{L.sign}</Text></Pressable>
                : <Text style={s.muted}>{p.read_only ? "" : L.pmWillSend}</Text>}
            </View>
          ))}
          {p.completion_sign_token && (
            <View style={[s.titleRow, { paddingVertical: 8, gap: 8 }]}>
              <Text style={[s.body1, { flex: 1 }]}>{L.signDone}</Text>
              {!p.read_only && <Pressable style={[s.button, { marginTop: 0 }]} onPress={() => (globalThis as any).open?.(signUrl(p.completion_sign_token, lang), "_self")}><Text style={s.buttonText}>{L.sign}</Text></Pressable>}
            </View>
          )}
          {dueNow.map((m, i) => (
            <View key={i} style={{ paddingVertical: 8 }}>
              <View style={s.titleRow}><Text style={[s.body1, { flex: 1 }]}>{L.payNow(m.name)}</Text><Text style={s.money}>{formatUSD(Number(m.amount))}</Text></View>
              <Text style={s.muted}>{L.callToPay(p.company_phone)}</Text>
            </View>
          ))}
        </View>

        {/* Money strip */}
        <View style={[s.row, { gap: 12, flexWrap: "wrap" }]}>
          <View style={[s.hero, { flex: 1, minWidth: 220 }]}>
            <Text style={s.heroLabel}>{L.balance}</Text>
            <Text style={s.heroValue}>{formatUSD(Number(p.balance))}</Text>
            <Text style={s.heroSub}>{L.paid} {formatUSD(Number(p.paid))}</Text>
          </View>
          <View style={[s.card, { flex: 1, minWidth: 220, marginVertical: 0 }]}>
            <Text style={s.statLabel}>{L.nextPay}</Text>
            <Text style={s.cardTitle}>{nextDue ? nextDue.name : L.allPaid}</Text>
            {nextDue && <Text style={s.money}>{formatUSD(Number(nextDue.amount))}</Text>}
            {nextDue && <Text style={s.muted}>{nextDue.status === "invoiced" ? L.dueNow : L.dueWhen}</Text>}
          </View>
        </View>
        <View style={s.card}>
          <Text style={s.cardTitle}>{L.money}</Text>
          {([[L.original, contract], [L.cos, cos], [L.revised, contract + cos], [L.invoiced, Number(p.invoiced ?? 0)], [L.paid, Number(p.paid)], [L.balance, Number(p.balance)]] as [string, number][])
            .map(([k, v], i) => (
              <View key={k} style={[s.titleRow, { paddingVertical: 4 }, (i === 2 || i === 5) && { borderTopWidth: 1, borderColor: theme.border, marginTop: 2, paddingTop: 6 }]}>
                <Text style={i === 2 || i === 5 ? s.cardTitle : s.body1}>{k}</Text>
                <Text style={i === 2 || i === 5 ? s.money : s.body1}>{formatUSD(v)}</Text>
              </View>
            ))}
          {pending.length > 0 && <Text style={[s.muted, { marginTop: 6 }]}>{L.pendingCos(pending.length, formatUSD(Number(p.pending_cos_total ?? 0)))}</Text>}
        </View>

        {(p.pm || p.salesperson) && (
          <View style={s.card}>
            <Text style={s.cardTitle}>{L.team}</Text>
            {p.pm && (
              <View style={[s.row, { marginVertical: 2 }]}>
                <Text style={s.body1}>{L.pm}: {p.pm}</Text>
                {p.pm_phone && <Pressable onPress={() => Linking.openURL(`tel:${String(p.pm_phone).replace(/[^\d+]/g, "")}`)}><Text style={[s.link, { marginLeft: 10 }]}>{p.pm_phone}</Text></Pressable>}
              </View>
            )}
            {p.salesperson && <Text style={s.body1}>{L.sales}: {p.salesperson}</Text>}
            {p.company_phone && <Text style={s.muted}>{L.office}: {p.company_phone}</Text>}
          </View>
        )}

        {(p.schedule as Row[]).length > 0 && (
          <>
            <Text style={s.h2}>{L.schedule}</Text>
            <View style={s.card}>
              {(p.schedule as Row[]).map((x, i) => (
                <View key={i} style={[s.titleRow, { paddingVertical: 6 }]}>
                  <Text style={[s.body1, { flex: 1 }]}>{x.done ? "✓ " : ""}{x.name}</Text>
                  <Text style={s.muted}>{day(x.start_date)}{x.end_date !== x.start_date ? ` – ${day(x.end_date)}` : ""}</Text>
                </View>
              ))}
              <Text style={[s.statLabel, { marginTop: 6 }]}>{L.scheduleNote}</Text>
            </View>
          </>
        )}

        <Text style={s.h2}>{L.payments}</Text>
        <View style={s.card}>
          {(p.milestones as Row[]).map((m, i) => (
            <View key={i} style={[s.titleRow, { paddingVertical: 6 }]}>
              <Text style={[s.body1, { flex: 1 }]}>{m.name}</Text>
              <Text style={[s.statLabel, { marginRight: 12 }]}>{m.status === "paid" ? L.paidTick : m.status === "invoiced" ? L.due : L.upcoming}</Text>
              <Text style={s.money}>{formatUSD(Number(m.amount))}</Text>
            </View>
          ))}
          {(p.payments as Row[]).length > 0 && <View style={s.divider} />}
          {(p.payments as Row[]).map((x, i) => (
            <View key={i} style={[s.titleRow, { paddingVertical: 4 }]}>
              <Text style={[s.muted, { flex: 1 }]}>{L.received(day(x.received_at), L.method[x.method] ?? L.method.other)}</Text>
              <Text style={s.muted}>{formatUSD(Number(x.amount))}</Text>
            </View>
          ))}
        </View>

        {Number(p.photo_count) > 0 && <PortalPhotos s={s} title={L.photos} token={token} day={day} />}

        {sections.length > 0 && (
          <>
            <Text style={s.h2}>{L.contract}</Text>
            <View style={s.card}>
              {sections.map(([name, lines]) => (
                <View key={name} style={{ marginBottom: 8 }}>
                  <Text style={s.cardTitle}>{name}</Text>
                  {lines.map((l, i) => (
                    <View key={i} style={[s.titleRow, { paddingVertical: 3 }]}>
                      <Text style={[s.body1, { flex: 1 }]}>{l.description} <Text style={s.muted}>({Number(l.quantity)} {l.unit})</Text></Text>
                      <Text style={s.muted}>{formatUSD(Number(l.total))}</Text>
                    </View>
                  ))}
                </View>
              ))}
              <View style={s.divider} />
              <View style={s.titleRow}><Text style={s.cardTitle}>{L.contractTotal}</Text><Text style={s.money}>{formatUSD(contract)}</Text></View>
              {L.englishOnly ? <Text style={[s.muted, { marginTop: 6 }]}>{L.englishOnly}</Text> : null}
            </View>
          </>
        )}

        {signedCOs.length > 0 && (
          <>
            <Text style={s.h2}>{L.signedCos}</Text>
            <View style={s.card}>
              {signedCOs.map((c) => (
                <View key={c.number} style={[s.titleRow, { paddingVertical: 4 }]}>
                  <Text style={[s.body1, { flex: 1 }]}>#{c.number} {c.title} <Text style={s.muted}>· {L.signedOn(day(c.signed_at))}</Text></Text>
                  <Text style={s.money}>{formatUSD(Number(c.total))}</Text>
                </View>
              ))}
            </View>
          </>
        )}

        {(p.punch as Row[]).length > 0 && (
          <>
            <Text style={s.h2}>{L.punch}</Text>
            <View style={s.card}>
              {(p.punch as Row[]).map((x, i) => (
                <Text key={i} style={[s.body1, { paddingVertical: 3 }]}>{x.done ? "✓" : "○"} {x.description}{x.by_client ? <Text style={s.muted}>{L.youAdded}</Text> : null}</Text>
              ))}
            </View>
          </>
        )}

        {p.warranty && (
          <View style={s.card}>
            <Text style={s.cardTitle}>{L.warranty}</Text>
            <Text style={s.body1}>{L.soft(day(p.warranty.softscape_until))}</Text>
            <Text style={s.body1}>{L.hard(day(p.warranty.hardscape_until))}</Text>
            {p.warranty_url && <Pressable onPress={() => Linking.openURL(p.warranty_url)}><Text style={[s.link, { marginTop: 8 }]}>{L.readWarranty}</Text></Pressable>}
          </View>
        )}
        {!p.warranty && p.warranty_url && (
          <Pressable onPress={() => Linking.openURL(p.warranty_url)}><Text style={[s.link, { marginTop: 8 }]}>{L.ourWarranty}</Text></Pressable>
        )}
        {p.contract_terms && <ContractTerms s={s} title={L.terms} text={p.contract_terms} />}

        {p.read_only ? <Text style={[s.muted, { marginTop: 16 }]}>{L.readOnly}</Text>
          : <AskBox s={s} L={L} token={token} status={p.status} hasWarranty={!!p.warranty} onSent={load} />}

        {(p.requests as Row[]).length > 0 && (
          <View style={{ marginTop: 8 }}>
            <Text style={s.statLabel}>{L.youSent}</Text>
            {(p.requests as Row[]).map((r, i) => (
              <Text key={i} style={[s.muted, { marginTop: 4 }]}>{day(r.created_at)} · {L.kinds[r.kind] ?? r.kind}: {r.body}</Text>
            ))}
          </View>
        )}
        {Platform.OS === "web" && (
          <Pressable onPress={() => (globalThis as any).print?.()}><Text style={[s.link, { marginTop: 16 }]}>{L.print}</Text></Pressable>
        )}
      </ScrollView>
    </ThemeContext.Provider>
  );
}

// Photos the PM chose to show, as short-lived links from the portal-files Edge Function.
export async function portalFiles(body: Row | FormData): Promise<Row> {
  const form = typeof FormData !== "undefined" && body instanceof FormData;
  const r = await fetch(`${SUPABASE_URL}/functions/v1/portal-files`, {
    method: "POST", body: form ? (body as FormData) : JSON.stringify(body),
    headers: form ? { apikey: SUPABASE_PUBLISHABLE_KEY } : { apikey: SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
  });
  const j = await r.json().catch(() => ({ error: "Something went wrong. Please try again." }));
  if (!r.ok || j.error) throw new Error(j.error ?? "Something went wrong.");
  return j;
}

function PortalPhotos({ s, title, token, day }: { s: S; title: string; token: string; day: (d?: string | null) => string }) {
  const theme = useTheme();
  const [photos, setPhotos] = useState<Row[] | null>(null);
  const [big, setBig] = useState<Row | null>(null);
  useEffect(() => { portalFiles({ action: "photos", token }).then((j) => setPhotos(j.photos ?? [])).catch(() => setPhotos([])); }, [token]);
  if (!photos || photos.length === 0) return null;
  return (
    <>
      <Text style={s.h2}>{title}</Text>
      {big && (
        <Pressable onPress={() => setBig(null)} style={[s.card, { alignItems: "center" }]}>
          <Image source={{ uri: big.url }} style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: 12 }} resizeMode="contain" />
          <Text style={[s.muted, { marginTop: 8 }]}>{[big.phase, big.caption, day(big.taken_at)].filter(Boolean).join(" · ")}</Text>
        </Pressable>
      )}
      <View style={[s.rowWrap, { gap: 10 }]}>
        {photos.map((p, i) => (
          <Pressable key={i} onPress={() => setBig(p)} style={{ width: 150 }}>
            <Image source={{ uri: p.url }} style={{ width: 150, height: 112, borderRadius: 12, backgroundColor: theme.surfaceAlt }} />
            {p.caption ? <Text style={s.statLabel} numberOfLines={1}>{p.caption}</Text> : null}
          </Pressable>
        ))}
      </View>
    </>
  );
}

function AskBox({ s, L, token, status, hasWarranty, onSent }: { s: S; L: Tx; token: string; status: string; hasWarranty: boolean; onSent: () => void }) {
  const theme = useTheme();
  const kinds: [string, string][] = [["message", L.msgPm]];
  if (["in_progress", "punch_list", "complete", "warranty"].includes(status)) kinds.push(["punch", L.addPunch]);
  if (hasWarranty) kinds.push(["warranty", L.warrantySvc]);
  const [kind, setKind] = useState("message");
  const [body, setBody] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const send = async () => {
    setNote(null); setBusy(true);
    try {
      await rpc("portal_request", { p_token: token, p_kind: kind, p_body: body, p_category: kind === "warranty" ? cat : null });
      setBody(""); setNote(L.sentOk); onSent();
    } catch (e: any) { setNote(e?.message ?? String(e)); }
    finally { setBusy(false); }
  };
  return (
    <View style={[s.card, { marginTop: 16 }]}>
      <Text style={s.cardTitle}>{L.ask}</Text>
      <View style={s.rowWrap}>
        {kinds.map(([k, label]) => (
          <Pressable key={k} onPress={() => setKind(k)} style={[s.chip, { marginTop: 6 }, kind === k && s.chipOn]}><Text style={[s.chipText, kind === k && s.chipTextOn]}>{label}</Text></Pressable>
        ))}
      </View>
      {kind === "warranty" && (
        <View style={s.rowWrap}>
          {L.cats.map(([k, label]) => (
            <Pressable key={k} onPress={() => setCat(k)} style={[s.chip, { marginTop: 6 }, cat === k && s.chipOn]}><Text style={[s.chipText, cat === k && s.chipTextOn]}>{label}</Text></Pressable>
          ))}
        </View>
      )}
      <TextInput style={[s.input, { flex: 0, marginTop: 8, minHeight: 80 }]} multiline value={body} onChangeText={setBody} maxLength={2000}
        placeholder={kind === "punch" ? L.phPunch : kind === "warranty" ? L.phWarranty : L.phMsg} placeholderTextColor={theme.textMuted} />
      <Pressable style={[s.button, (busy || !body.trim()) && { opacity: 0.5 }]} disabled={busy || !body.trim()} onPress={send}><Text style={s.buttonText}>{busy ? L.sending : L.send}</Text></Pressable>
      {note && <Text style={[s.muted, { marginTop: 6 }]}>{note}</Text>}
    </View>
  );
}

// ------------------------------------------------------------------ staff: share the links
export function PortalShare({ s, projectId, canEdit }: { s: S; projectId: string; canEdit: boolean }) {
  const theme = useTheme();
  const [links, setLinks] = useState<Row[]>([]);
  const [copied, setCopied] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState("");
  const [readOnly, setReadOnly] = useState(false);
  const refresh = useCallback(() => {
    supabase.from("portal_links").select("token, label, read_only, last_opened_at, created_at").eq("project_id", projectId).is("revoked_at", null)
      .gt("expires_at", new Date().toISOString()).order("created_at").then(({ data }) => setLinks(data ?? []));
  }, [projectId]);
  useEffect(() => { if (canEdit) refresh(); }, [canEdit, refresh]);
  if (!canEdit) return null;
  const run = async (fn: () => Promise<unknown>) => { setProblem(null); try { await fn(); refresh(); } catch (e: any) { setProblem(e.message); } };
  const copy = async (t: string) => { try { await (globalThis as any).navigator?.clipboard?.writeText(portalUrl(t)); setCopied(t); setTimeout(() => setCopied(null), 2000); } catch { /* ignore */ } };
  const day = (d?: string | null) => (d ? new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");
  return (
    <View style={{ marginTop: 14 }}>
      <Text style={s.statLabel}>Client portal</Text>
      {links.map((l) => (
        <View key={l.token} style={{ marginTop: 6 }}>
          <Text style={s.body1}>{l.label ?? "Client link"}{l.read_only ? " · view only" : ""}</Text>
          <Text style={s.tdMuted}>{l.last_opened_at ? `Last opened ${day(l.last_opened_at)}` : "Not opened yet"}</Text>
          <View style={[s.row, { marginVertical: 2, flexWrap: "wrap" }]}>
            <Pressable onPress={() => copy(l.token)}><Text style={s.link}>{copied === l.token ? "Copied ✓" : "Copy link"}</Text></Pressable>
            <Pressable onPress={() => (globalThis as any).open?.(`${portalUrl(l.token)}?preview=1`, "_blank")}><Text style={[s.link, { marginLeft: 14 }]}>Preview as client</Text></Pressable>
            <Pressable onPress={() => run(() => rpc("revoke_portal_link", { p_token: l.token }))}><Text style={[s.link, { marginLeft: 14 }]}>Turn off</Text></Pressable>
          </View>
        </View>
      ))}
      {links.length === 0 && <Pressable onPress={() => run(() => rpc("create_portal_link", { p_project: projectId }))}><Text style={s.link}>Get client portal link</Text></Pressable>}
      {adding ? (
        <View style={{ marginTop: 8 }}>
          <TextInput style={[s.input, { flex: 0 }]} value={label} onChangeText={setLabel} maxLength={60} placeholder="Who is it for? e.g. Bob (husband)" placeholderTextColor={theme.textMuted} />
          <Pressable onPress={() => setReadOnly(!readOnly)} style={{ flexDirection: "row", gap: 8, alignItems: "center", marginTop: 6 }}>
            <View style={[s.checkbox, readOnly && s.checkboxOn]}>{readOnly && <Text style={s.checkmark}>✓</Text>}</View>
            <Text style={s.body1}>View only (can't send requests)</Text>
          </Pressable>
          <View style={[s.row, { marginTop: 6 }]}>
            <Pressable onPress={() => run(async () => { await rpc("create_named_portal_link", { p_project: projectId, p_label: label, p_read_only: readOnly }); setAdding(false); setLabel(""); setReadOnly(false); })}>
              <Text style={s.link}>Make link</Text>
            </Pressable>
            <Pressable onPress={() => setAdding(false)}><Text style={[s.link, { marginLeft: 14 }]}>Cancel</Text></Pressable>
          </View>
        </View>
      ) : (
        links.length > 0 && <Pressable onPress={() => setAdding(true)}><Text style={[s.link, { marginTop: 6 }]}>+ Link for another person</Text></Pressable>
      )}
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
    </View>
  );
}

function ContractTerms({ s, title, text }: { s: S; title: string; text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={s.card}>
      <Pressable onPress={() => setOpen(!open)}><Text style={s.cardTitle}>{open ? "▾" : "▸"} {title}</Text></Pressable>
      {open && <Text style={[s.body1, { marginTop: 6 }]}>{text}</Text>}
    </View>
  );
}
