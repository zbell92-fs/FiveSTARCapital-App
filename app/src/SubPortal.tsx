// Sub portal. Public page /sub/<token> (no login): one link per sub per company, branded as that company.
// Shows the job address + access notes + PM, never the client. Scope at COST. What still needs signing (links to /sign),
// payments with why they're held, compliance, punch / warranty items they can mark done (the PM confirms).
// English / Spanish: starts in the sub's saved language; switching saves it for them.
// Also the staff box that shares the link (project page, Subs section).
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { formatUSD } from "@fsc/core";
import { supabase } from "./supabase";
import { portalFiles } from "./Portal";
import { makeTheme, ThemeContext, useTheme } from "./theme";
import { makeStyles, type S } from "./styles";

type Row = Record<string, any>;
type Lang = "en" | "es";
export const subPortalUrl = (token: string) => `https://fivestarcapital.vercel.app/sub/${token}`;
const signUrl = (token: string, lang: Lang) => `https://fivestarcapital.vercel.app/sign/${token}${lang === "es" ? "?lang=es" : ""}`;

async function rpc(fn: string, args: Row) {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data;
}

const T = {
  en: {
    loc: "en-US", yourWork: (c: string) => `Your work with ${c}`, toSign: "Needs your signature", sign: "Review & sign",
    contract: "Subcontract", co: (n: number, t: string) => `Change order ${n}: ${t}`, papersTitle: "Your papers on file",
    comp: { ok: "Current", soon: "Expires soon", expired: "Expired", missing: "Not on file", unknown: "No date on file" } as Record<string, string>,
    compItems: { "CSLB license": "CSLB license", "General liability insurance": "General liability insurance", "Workers' comp": "Workers' comp", "City business license": "City business license", "W-9": "W-9" } as Record<string, string>,
    holdsPay: "Payments are held while this is expired or missing.",
    allCurrent: "All current ✓", sendPaper: "Send us a new paper", chooseFile: "Choose file and send", uploading: "Sending…",
    uploaded: "Got it. The office will check it and update your dates.", fileHint: "PDF or a clear photo, up to 15 MB.",
    docKinds: { insurance_wc: "Workers' comp", insurance_gl: "Liability insurance", license: "CSLB license", city_license: "City license", w9: "W-9", other: "Other" } as Record<string, string>,
    emailTo: (e: string) => `Email a copy to ${e}, or text a photo to your PM.`, emailPm: "Text a photo to your PM or the office.",
    active: "Active jobs", finished: "Finished jobs", none: "No jobs with us right now.",
    maps: "Directions", access: "Access", pm: "PM", start: "Starts", expected: "Expected done by",
    confirm: "Confirm", confirmed: "Confirmed ✓", dates: "Your dates", scope: "Your scope", total: "Total", show: "Show scope", hide: "Hide scope",
    signed: (d: string) => `Signed ${d}`, notSigned: "Not signed", cos: "Change orders",
    punch: "Punch list", warranty: "Warranty calls", markDone: "Mark done", waitingPm: "Waiting for the PM to check", doneOk: "Done ✓",
    message: "Message the PM", msgPh: "Your message", send: "Send", sent: "Sent.",
    payments: "Payments", noPay: "No payments yet.", takenOut: "taken out", net: "You get",
    st: { pending_trigger: "Waiting on the client's payment for this stage", awaiting_pm: "Waiting for the PM to okay the work",
      awaiting_office: "With the office for final approval", approved: "Approved: payment on the way" } as Record<string, string>,
    paid: (d: string, m: string, n?: string) => `Paid ${d}${m === "check" ? ` by check${n ? ` #${n}` : ""}` : m === "ach" ? " by bank transfer" : ""}`,
    held: "On hold:", advance: "Advance", backcharge: "Back-charge (comes out of your next payment)",
    cost: "Amounts are your price (cost). Prices to the homeowner are never shown here.",
  },
  es: {
    loc: "es-US", yourWork: (c: string) => `Su trabajo con ${c}`, toSign: "Necesita su firma", sign: "Revisar y firmar",
    contract: "Subcontrato", co: (n: number, t: string) => `Orden de cambio ${n}: ${t}`, papersTitle: "Sus documentos",
    comp: { ok: "Vigente", soon: "Vence pronto", expired: "Vencido", missing: "No lo tenemos", unknown: "Sin fecha" } as Record<string, string>,
    compItems: { "CSLB license": "Licencia CSLB", "General liability insurance": "Seguro de responsabilidad general", "Workers' comp": "Seguro de compensación (workers' comp)", "City business license": "Licencia de negocio de la ciudad", "W-9": "W-9" } as Record<string, string>,
    holdsPay: "Los pagos se detienen mientras esto esté vencido o falte.",
    allCurrent: "Todo vigente ✓", sendPaper: "Mándenos un documento nuevo", chooseFile: "Elegir archivo y enviar", uploading: "Enviando…",
    uploaded: "Recibido. La oficina lo revisará y actualizará sus fechas.", fileHint: "PDF o una foto clara, hasta 15 MB.",
    docKinds: { insurance_wc: "Workers' comp", insurance_gl: "Seguro de responsabilidad", license: "Licencia CSLB", city_license: "Licencia de la ciudad", w9: "W-9", other: "Otro" } as Record<string, string>,
    emailTo: (e: string) => `Mande una copia a ${e}, o mande una foto por texto a su PM.`, emailPm: "Mande una foto por texto a su PM o a la oficina.",
    active: "Trabajos activos", finished: "Trabajos terminados", none: "No tiene trabajos con nosotros ahora.",
    maps: "Cómo llegar", access: "Acceso", pm: "PM", start: "Empieza", expected: "Terminar para",
    confirm: "Confirmar", confirmed: "Confirmado ✓", dates: "Sus fechas", scope: "Su trabajo", total: "Total", show: "Ver trabajo", hide: "Ocultar",
    signed: (d: string) => `Firmado ${d}`, notSigned: "Sin firmar", cos: "Órdenes de cambio",
    punch: "Pendientes", warranty: "Llamadas de garantía", markDone: "Marcar terminado", waitingPm: "Esperando revisión del PM", doneOk: "Terminado ✓",
    message: "Mensaje al PM", msgPh: "Su mensaje", send: "Enviar", sent: "Enviado.",
    payments: "Pagos", noPay: "Todavía no hay pagos.", takenOut: "descontado", net: "Usted recibe",
    st: { pending_trigger: "Esperando el pago del cliente para esta etapa", awaiting_pm: "Esperando que el PM apruebe el trabajo",
      awaiting_office: "En la oficina para aprobación final", approved: "Aprobado: el pago va en camino" } as Record<string, string>,
    paid: (d: string, m: string, n?: string) => `Pagado ${d}${m === "check" ? ` con cheque${n ? ` #${n}` : ""}` : m === "ach" ? " por transferencia" : ""}`,
    held: "Detenido:", advance: "Adelanto", backcharge: "Cargo (se descuenta de su próximo pago)",
    cost: "Los montos son su precio (costo). Aquí nunca se muestran los precios al cliente.",
  },
};

export function SubPortalPage({ token }: { token: string }) {
  const [p, setP] = useState<Row | null>(null);
  const [lang, setLang] = useState<Lang>("en");
  const load = useCallback(() => rpc("get_sub_portal", { p_token: token }).then((d) => {
    setP(d);
    const asked = Platform.OS === "web" ? new URLSearchParams(window.location.search).get("lang") : null;
    setLang(asked === "es" || asked === "en" ? asked : d?.language === "es" ? "es" : "en");
  }).catch((e) => setP({ error: e.message })), [token]);
  useEffect(() => { load(); }, [load]);
  const theme = useMemo(() => makeTheme(p?.company_slug === "capital" ? "capital" : "fivestar", false), [p?.company_slug]);
  const s = useMemo(() => makeStyles(theme), [theme]);
  const L = T[lang];
  const day = (d?: string | null) => (d ? new Date(d.length === 10 ? `${d}T12:00:00` : d).toLocaleDateString(L.loc, { month: "short", day: "numeric", year: "numeric" }) : "");
  const act = async (action: string, id?: string | null, body?: string | null) => {
    await rpc("sub_portal_action", { p_token: token, p_action: action, p_id: id ?? null, p_body: body ?? null });
    await load();
  };
  const switchLang = (k: Lang) => { setLang(k); rpc("sub_portal_action", { p_token: token, p_action: "language", p_body: k }).catch(() => {}); };

  if (!p) return <View style={s.center}><ActivityIndicator color={theme.primary} /></View>;
  if (p.error) return <View style={s.center}><Text style={[s.body1, { padding: 24, textAlign: "center" }]}>{p.error}</Text></View>;

  const jobs = p.jobs as Row[];
  const toSign: { key: string; label: string; where: string; total: number; token: string }[] = [];
  for (const j of jobs) {
    if (j.contract && j.contract.status !== "signed" && j.contract.sign_token) toSign.push({ key: `c${j.project_id}`, label: L.contract, where: j.address, total: Number(j.contract.total), token: j.contract.sign_token });
    for (const c of j.change_orders as Row[]) if (!c.signed && c.sign_token) toSign.push({ key: `o${j.project_id}${c.number}`, label: L.co(c.number, c.title), where: j.address, total: Number(c.total), token: c.sign_token });
  }
  const comp = (p.compliance as Row[]).filter((c) => c.state !== "ok");
  const active = jobs.filter((j) => !j.done);
  const finished = jobs.filter((j) => j.done);

  return (
    <ThemeContext.Provider value={theme}>
      <ScrollView style={{ backgroundColor: theme.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 48, maxWidth: 760, width: "100%", alignSelf: "center" }}>
        <View style={[s.titleRow, { alignItems: "flex-start" }]}>
          <View style={[s.brandBlock, { flex: 1 }]}>
            <Text style={s.brandName}>{p.company}</Text>
            <Text style={s.brandSub}>CSLB #{p.cslb_license}{p.company_phone ? ` · ${p.company_phone}` : ""}</Text>
          </View>
          <View style={s.row}>
            {(["en", "es"] as Lang[]).map((k) => (
              <Pressable key={k} onPress={() => switchLang(k)} style={[s.chip, lang === k && s.chipOn]}>
                <Text style={[s.chipText, lang === k && s.chipTextOn]}>{k === "en" ? "English" : "Español"}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        <Text style={s.eyebrow}>{L.yourWork(p.company)}</Text>
        <Text style={s.title}>{p.sub}</Text>

        <Compliance s={s} L={L} p={p} items={comp} day={day} token={token} onDone={load} />

        {toSign.length > 0 && (
          <View style={[s.card, { borderColor: theme.primary, marginTop: 12 }]}>
            <Text style={s.cardTitle}>{L.toSign}</Text>
            {toSign.map((x) => (
              <View key={x.key} style={[s.titleRow, { paddingVertical: 8, gap: 8 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={s.body1}>{x.label}</Text>
                  <Text style={s.muted}>{x.where} · {formatUSD(x.total)}</Text>
                </View>
                <Pressable style={[s.button, { marginTop: 0 }]} onPress={() => (globalThis as any).open?.(signUrl(x.token, lang), "_self")}><Text style={s.buttonText}>{L.sign}</Text></Pressable>
              </View>
            ))}
          </View>
        )}

        <Text style={s.h2}>{L.active}</Text>
        {active.length === 0 && <Text style={s.muted}>{L.none}</Text>}
        {active.map((j) => <Job key={j.project_id} s={s} L={L} j={j} day={day} lang={lang} act={act} />)}

        <Payments s={s} L={L} rows={p.payments as Row[]} day={day} />

        {finished.length > 0 && (
          <>
            <Text style={s.h2}>{L.finished}</Text>
            {finished.map((j) => <Job key={j.project_id} s={s} L={L} j={j} day={day} lang={lang} act={act} />)}
          </>
        )}
        <Text style={[s.statLabel, { marginTop: 16 }]}>{L.cost}</Text>
      </ScrollView>
    </ThemeContext.Provider>
  );
}

type Tx = (typeof T)["en"];

const DOC_KINDS = ["insurance_wc", "insurance_gl", "license", "city_license", "w9", "other"] as const;

function Compliance({ s, L, p, items, day, token, onDone }: { s: S; L: Tx; p: Row; items: Row[]; day: (d?: string | null) => string; token: string; onDone: () => Promise<void> }) {
  const theme = useTheme();
  const [kind, setKind] = useState<string>("insurance_wc");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const blocking = items.some((c) => c.blocking && ["expired", "missing"].includes(c.state));
  const pickAndSend = () => {
    if (Platform.OS !== "web") return;
    const input = document.createElement("input");
    input.type = "file"; input.accept = "application/pdf,image/*";
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      setBusy(true); setNote(null);
      try {
        const form = new FormData();
        form.append("token", token); form.append("kind", kind); form.append("file", f, f.name);
        await portalFiles(form);
        setNote(L.uploaded); await onDone();
      } catch (e: any) { setNote(e?.message ?? String(e)); } finally { setBusy(false); }
    };
    input.click();
  };
  return (
    <View style={[s.card, { marginTop: 12, borderColor: blocking ? theme.warn.fg : theme.border }]}>
      <Text style={s.cardTitle}>{L.papersTitle}</Text>
      {items.length === 0 && <Text style={s.body1}>{L.allCurrent}</Text>}
      {items.map((c) => (
        <View key={c.item} style={[s.titleRow, { paddingVertical: 4 }]}>
          <Text style={[s.body1, { flex: 1 }]}>{L.compItems[c.item] ?? c.item}</Text>
          <Text style={[s.badge, { marginTop: 0 }, c.state === "soon" ? s.notice : s.warn]}>{L.comp[c.state] ?? c.state}{c.date ? ` · ${day(c.date)}` : ""}</Text>
        </View>
      ))}
      {blocking && <Text style={[s.muted, { marginTop: 6 }]}>{L.holdsPay}</Text>}
      <Text style={[s.statLabel, { marginTop: 10 }]}>{L.sendPaper}</Text>
      <View style={s.rowWrap}>
        {DOC_KINDS.map((k) => (
          <Pressable key={k} onPress={() => setKind(k)} style={[s.chip, { marginTop: 6 }, kind === k && s.chipOn]}>
            <Text style={[s.chipText, kind === k && s.chipTextOn]}>{L.docKinds[k]}</Text>
          </Pressable>
        ))}
      </View>
      {Platform.OS === "web" ? (
        <Pressable disabled={busy} style={[s.button, busy && { opacity: 0.5 }]} onPress={pickAndSend}>
          <Text style={s.buttonText}>{busy ? L.uploading : L.chooseFile}</Text>
        </Pressable>
      ) : <Text style={[s.muted, { marginTop: 6 }]}>{p.company_email ? L.emailTo(p.company_email) : L.emailPm}</Text>}
      <Text style={[s.tdMuted, { marginTop: 6 }]}>{L.fileHint}</Text>
      {note && <Text style={[s.body1, { marginTop: 8 }]}>{note}</Text>}
    </View>
  );
}

function Job({ s, L, j, day, lang, act }: { s: S; L: Tx; j: Row; day: (d?: string | null) => string; lang: Lang; act: (a: string, id?: string | null, body?: string | null) => Promise<void> }) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>, ok?: string) => {
    setBusy(true); setNote(null);
    try { await fn(); if (ok) setNote(ok); } catch (e: any) { setNote(e?.message ?? String(e)); } finally { setBusy(false); }
  };
  const maps = `https://maps.google.com/?q=${encodeURIComponent([j.street, j.city, j.postal_code].filter(Boolean).join(", "))}`;
  const lines = (j.contract?.lines ?? []) as Row[];
  return (
    <View style={[s.card, j.done && { opacity: 0.8 }]}>
      <View style={[s.titleRow, { alignItems: "flex-start" }]}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <Text style={s.cardTitle}>{j.street ?? j.address}</Text>
          {j.city && <Text style={s.muted}>{j.city}</Text>}
        </View>
        <Pressable onPress={() => Linking.openURL(maps)}><Text style={s.link}>{L.maps}</Text></Pressable>
      </View>
      {j.access_notes && <Text style={[s.badge, s.info]}>{L.access}: {j.access_notes}</Text>}
      {j.pm && (
        <View style={[s.row, { marginVertical: 4 }]}>
          <Text style={s.body1}>{L.pm}: {j.pm}</Text>
          {j.pm_phone && <Pressable onPress={() => Linking.openURL(`tel:${String(j.pm_phone).replace(/[^\d+]/g, "")}`)}><Text style={[s.link, { marginLeft: 10 }]}>{j.pm_phone}</Text></Pressable>}
        </View>
      )}
      {(j.start || j.expected_by) && (
        <Text style={s.body1}>{j.start ? `${L.start} ${day(j.start)}` : ""}{j.start && j.expected_by ? " · " : ""}{j.expected_by ? `${L.expected} ${day(j.expected_by)}` : ""}</Text>
      )}

      {(j.schedule as Row[]).length > 0 && (
        <View style={{ marginTop: 8 }}>
          <Text style={s.statLabel}>{L.dates}</Text>
          {(j.schedule as Row[]).map((x) => (
            <View key={x.id} style={[s.titleRow, { paddingVertical: 4 }]}>
              <Text style={[s.body1, { flex: 1 }]}>{x.done ? "✓ " : ""}{x.name} <Text style={s.muted}>· {day(x.start)}{x.end !== x.start ? ` – ${day(x.end)}` : ""}</Text></Text>
              {x.confirmed || x.done ? <Text style={s.tdMuted}>{L.confirmed}</Text>
                : <Pressable disabled={busy} onPress={() => run(() => act("confirm_dates", x.id))}><Text style={s.link}>{L.confirm}</Text></Pressable>}
            </View>
          ))}
        </View>
      )}

      {j.contract && (
        <View style={{ marginTop: 8 }}>
          <View style={s.titleRow}>
            <Text style={s.statLabel}>{L.scope} · {j.contract.status === "signed" ? L.signed(day(j.contract.signed_at)) : L.notSigned}</Text>
            <Text style={s.money}>{formatUSD(Number(j.contract.total))}</Text>
          </View>
          {lines.length > 0 && <Pressable onPress={() => setOpen(!open)}><Text style={s.link}>{open ? L.hide : L.show}</Text></Pressable>}
          {open && lines.map((l, i) => (
            <View key={i} style={[s.titleRow, { paddingVertical: 3 }]}>
              <Text style={[s.body1, { flex: 1 }]}>{l.description} <Text style={s.muted}>({Number(l.quantity)} {l.unit} × {formatUSD(Number(l.unit_cost))})</Text></Text>
              <Text style={s.muted}>{formatUSD(Number(l.total))}</Text>
            </View>
          ))}
          {j.contract.status === "signed" && j.contract.sign_token && (
            <Pressable onPress={() => (globalThis as any).open?.(signUrl(j.contract.sign_token, lang), "_blank")}><Text style={[s.tdMuted, { textDecorationLine: "underline" }]}>{L.contract}</Text></Pressable>
          )}
        </View>
      )}

      {(j.change_orders as Row[]).length > 0 && (
        <View style={{ marginTop: 8 }}>
          <Text style={s.statLabel}>{L.cos}</Text>
          {(j.change_orders as Row[]).map((c) => (
            <View key={c.number} style={[s.titleRow, { paddingVertical: 3 }]}>
              <Text style={[s.body1, { flex: 1 }]}>{L.co(c.number, c.title)} <Text style={s.muted}>· {c.signed ? L.signed(day(c.signed_at)) : L.notSigned}</Text></Text>
              <Text style={s.muted}>{formatUSD(Number(c.total))}</Text>
            </View>
          ))}
        </View>
      )}

      {([["punch", L.punch, "punch_done"], ["warranty", L.warranty, "warranty_done"]] as const).map(([key, title, action]) => (j[key] as Row[]).length > 0 && (
        <View key={key} style={{ marginTop: 8 }}>
          <Text style={s.statLabel}>{title}</Text>
          {(j[key] as Row[]).map((x) => {
            const closed = key === "punch" ? x.done : x.status === "resolved" || x.status === "denied";
            return (
              <View key={x.id} style={[s.titleRow, { paddingVertical: 4 }]}>
                <Text style={[s.body1, { flex: 1 }]}>{closed ? "✓" : "○"} {x.description}</Text>
                {closed ? <Text style={s.tdMuted}>{L.doneOk}</Text>
                  : x.sub_done ? <Text style={s.tdMuted}>{L.waitingPm}</Text>
                  : <Pressable disabled={busy} onPress={() => run(() => act(action, x.id))}><Text style={s.link}>{L.markDone}</Text></Pressable>}
              </View>
            );
          })}
        </View>
      ))}

      {!j.done && (
        <View style={{ marginTop: 10 }}>
          <TextInput style={[s.input, { flex: 0, minHeight: 56 }]} multiline value={msg} onChangeText={setMsg} maxLength={2000}
            placeholder={`${L.message}…`} placeholderTextColor={theme.textMuted} />
          <Pressable style={[s.button, (busy || !msg.trim()) && { opacity: 0.5 }]} disabled={busy || !msg.trim()}
            onPress={() => run(async () => { await act("message", j.project_id, msg); setMsg(""); }, L.sent)}>
            <Text style={s.buttonText}>{L.send}</Text>
          </Pressable>
        </View>
      )}
      {note && <Text style={[s.muted, { marginTop: 6 }]}>{note}</Text>}
    </View>
  );
}

function Payments({ s, L, rows, day }: { s: S; L: Tx; rows: Row[]; day: (d?: string | null) => string }) {
  const theme = useTheme();
  return (
    <>
      <Text style={s.h2}>{L.payments}</Text>
      <View style={s.card}>
        {rows.length === 0 && <Text style={s.muted}>{L.noPay}</Text>}
        {rows.map((x, i) => {
          const gross = Number(x.gross), out = Number(x.taken_out ?? 0), net = Number(x.net);
          const holds = (x.holds ?? []) as string[];
          return (
            <View key={x.id} style={[{ paddingVertical: 8 }, i > 0 && { borderTopWidth: 1, borderColor: theme.border }]}>
              <View style={s.titleRow}>
                <Text style={[s.body1, { flex: 1 }]}>{x.kind === "advance" ? L.advance : x.kind === "backcharge" ? L.backcharge : x.what} <Text style={s.muted}>· {x.address}</Text></Text>
                <Text style={s.money}>{formatUSD(net)}</Text>
              </View>
              {out > 0 && <Text style={s.muted}>{formatUSD(gross)} − {formatUSD(out)} {L.takenOut} = {L.net} {formatUSD(net)}</Text>}
              {x.note && (x.kind !== "sub_payment" || out > 0) && <Text style={s.muted}>{x.note}</Text>}
              {x.kind !== "backcharge" && (
                <Text style={[s.badge, x.status === "paid" ? s.good : holds.length ? s.warn : s.notice]}>
                  {x.status === "paid" ? L.paid(day(x.paid_at), x.method, x.check_number) : L.st[x.status] ?? x.status}
                </Text>
              )}
              {holds.length > 0 && <Text style={[s.muted, { marginTop: 4 }]}>{L.held} {holds.join(" · ")}</Text>}
            </View>
          );
        })}
      </View>
    </>
  );
}

// ------------------------------------------------------------------ staff: share a sub's page (one per company)
export function SubPortalShare({ s, subId, projectId, canEdit }: { s: S; subId: string; projectId: string; canEdit: boolean }) {
  const [company, setCompany] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<Row | null>(null);
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (!canEdit) return;
    supabase.from("projects").select("company_id").eq("id", projectId).single().then(({ data }) => {
      const c = data?.company_id ?? null;
      setCompany(c);
      if (c) supabase.rpc("sub_portal_status", { p_sub: subId, p_company: c }).then(({ data: st }) => setStatus(st ?? null));
    });
  }, [projectId, subId, canEdit]);
  if (!canEdit || !company || status === null) return null;
  const get = async () => { setProblem(null); try { setUrl(subPortalUrl(await rpc("create_sub_portal_link", { p_sub: subId, p_company: company }))); } catch (e: any) { setProblem(e.message); } };
  const off = async () => { setProblem(null); try { await rpc("revoke_sub_portal_links", { p_sub: subId, p_company: company }); setUrl(null); setStatus({ active: false }); } catch (e: any) { setProblem(e.message); } };
  const copy = async () => { try { await (globalThis as any).navigator?.clipboard?.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ } };
  const opened = status.last_opened_at ? new Date(status.last_opened_at).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : null;
  return (
    <View style={{ marginTop: 10 }}>
      {opened && <Text style={s.tdMuted}>Sub last opened their page {opened}</Text>}
      {url ? (
        <View>
          <Text style={[s.statLabel, { marginTop: 4 }]}>Their page for every job with this company (no login, no client prices):</Text>
          <Text selectable style={[s.prop, { fontSize: 12 }]}>{url}</Text>
          <View style={[s.row, { marginVertical: 4 }]}>
            <Pressable onPress={copy}><Text style={s.link}>{copied ? "Copied ✓" : "Copy"}</Text></Pressable>
            <Pressable onPress={() => (globalThis as any).open?.(url, "_blank")}><Text style={[s.link, { marginLeft: 16 }]}>Open</Text></Pressable>
            <Pressable onPress={off}><Text style={[s.link, { marginLeft: 16 }]}>Turn off</Text></Pressable>
          </View>
        </View>
      ) : (
        <Pressable onPress={get}><Text style={s.link}>Get sub's page link</Text></Pressable>
      )}
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
    </View>
  );
}

// ------------------------------------------------------------------ staff: access notes subs see (gate code, dogs, parking)
export function AccessNotes({ s, projectId, canEdit }: { s: S; projectId: string; canEdit: boolean }) {
  const theme = useTheme();
  const [v, setV] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { rpc("get_access_notes", { p_project: projectId }).then((t) => { setV(t ?? ""); setSaved(t ?? ""); }).catch(() => setV("")); }, [projectId]);
  if (v === null) return null;
  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>Access notes for subs</Text>
      <Text style={s.tdMuted}>Gate code, dogs, parking, where to stage materials. Subs see this on their page.</Text>
      <TextInput editable={canEdit} style={[s.input, { flex: 0, marginTop: 8, minHeight: 48 }]} multiline value={v} onChangeText={setV} maxLength={500}
        placeholder="e.g. Side gate code 1234 · dog in back yard · park on the street" placeholderTextColor={theme.textMuted} />
      {canEdit && v !== saved && (
        <Pressable style={s.button} onPress={async () => { setMsg(null); try { await rpc("set_access_notes", { p_project: projectId, p_notes: v }); setSaved(v); } catch (e: any) { setMsg(e.message); } }}>
          <Text style={s.buttonText}>Save</Text>
        </Pressable>
      )}
      {msg && <Text style={[s.badge, s.warn]}>{msg}</Text>}
    </View>
  );
}
