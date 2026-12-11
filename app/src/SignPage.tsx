// Public signing page: /sign/<token>. No login. Subs see their contract at cost; clients see the change order at price.
import { ContractView, ChangeOrderNotices } from "./Contract";
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { formatUSD } from "@fsc/core";
import { getSignRequest, signDocument } from "./data";
import { makeTheme, ThemeContext } from "./theme";
import { makeStyles } from "./styles";

type Lang = "en" | "es";
const T = {
  en: {
    subAgreement: "Subcontract agreement", walkthrough: "Final walkthrough", changeOrder: (n: any) => `Change order ${n}`,
    confirming: "What you're confirming", openPunch: "Open punch list items", nonePunch: "None. Everything is finished.",
    warranty: "Your warranty", soft: (d: string) => `Plants and softscape: through ${d}`, hard: (d: string) => `Hardscape, irrigation and lighting: through ${d}`,
    scope: "Scope of work", changes: "Changes", credit: "Credit · ", total: "Total", schedule: "Payment schedule",
    scheduleNote: "Each payment is released when that milestone is complete and approved. Payments can't be released until this agreement is signed.",
    sign: "Sign", signedBy: (n: string) => `✓ Signed${n ? ` by ${n}` : ""}`, thanks: (c: string) => `Thank you. ${c} has been notified. You can close this page.`,
    subTerms: (sub: string, c: string) => `By signing, ${sub} agrees to perform the scope above for the total shown, on the payment schedule above, in a workmanlike manner and in line with ${c}'s subcontractor terms, including holding a valid license and insurance.`,
    doneTerms: (c: string) => `By signing, I confirm the statements above about my project with ${c}.`,
    coTerms: (c: string) => `By signing, I approve this change to my contract with ${c}. The total above is added to (or credited against) my contract and is due as agreed.`,
    subCo: (n: any) => `Change order ${n} · your part`, subCoNote: "Only your work on this change order is shown, at your price.",
    subCoTerms: (sub: string, c: string) => `By signing, ${sub} agrees to this change to its subcontract with ${c}: the work above is added to (or taken off) its scope for the amount shown, under the same terms as its subcontract.`,
    typeName: "Type your full name", esign: "I agree to sign electronically, and my typed name is my signature.",
    signing: "Signing…", records: "Signed records include the date, time, name and device for verification.", englishRules: "",
    dateLocale: "en-US",
  },
  es: {
    subAgreement: "Contrato de subcontratista", walkthrough: "Revisión final", changeOrder: (n: any) => `Orden de cambio ${n}`,
    confirming: "Lo que usted confirma", openPunch: "Pendientes abiertos", nonePunch: "Ninguno. Todo está terminado.",
    warranty: "Su garantía", soft: (d: string) => `Plantas y jardinería: hasta el ${d}`, hard: (d: string) => `Construcción, riego e iluminación: hasta el ${d}`,
    scope: "Alcance del trabajo", changes: "Cambios", credit: "Crédito · ", total: "Total", schedule: "Calendario de pagos",
    scheduleNote: "Cada pago se libera cuando esa etapa está terminada y aprobada. No se puede liberar ningún pago hasta que este contrato esté firmado.",
    sign: "Firmar", signedBy: (n: string) => `✓ Firmado${n ? ` por ${n}` : ""}`, thanks: (c: string) => `Gracias. Se le avisó a ${c}. Ya puede cerrar esta página.`,
    subTerms: (sub: string, c: string) => `Al firmar, ${sub} se compromete a realizar el trabajo descrito arriba por el total indicado, según el calendario de pagos de arriba, con buena calidad de trabajo y de acuerdo con los términos para subcontratistas de ${c}, incluyendo mantener una licencia y seguro vigentes.`,
    doneTerms: (c: string) => `Al firmar, confirmo lo indicado arriba sobre mi proyecto con ${c}.`,
    coTerms: (c: string) => `Al firmar, apruebo este cambio a mi contrato con ${c}. El total de arriba se suma a (o se acredita contra) mi contrato y se paga según lo acordado.`,
    subCo: (n: any) => `Orden de cambio ${n} · su parte`, subCoNote: "Solo se muestra su trabajo en esta orden de cambio, a su precio.",
    subCoTerms: (sub: string, c: string) => `Al firmar, ${sub} acepta este cambio a su subcontrato con ${c}: el trabajo de arriba se suma a (o se quita de) su alcance por el monto indicado, bajo los mismos términos de su subcontrato.`,
    typeName: "Escriba su nombre completo", esign: "Acepto firmar electrónicamente, y mi nombre escrito es mi firma.",
    signing: "Firmando…", records: "Los registros firmados incluyen la fecha, la hora, el nombre y el dispositivo para verificación.",
    englishRules: "Las descripciones del trabajo están en inglés. Si hay alguna diferencia, la versión en inglés es la que vale.",
    dateLocale: "es-US",
  },
};
const startLang = (): Lang => {
  if (Platform.OS !== "web") return "en";
  const q = new URLSearchParams(window.location.search).get("lang");
  if (q === "es" || q === "en") return q;
  return (navigator.language ?? "").toLowerCase().startsWith("es") ? "es" : "en";
};

export function SignPage({ token }: { token: string }) {
  const [lang, setLang] = useState<Lang>(startLang);
  const L = T[lang];
  const [doc, setDoc] = useState<Record<string, any> | null>(null);
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    getSignRequest(token).then((d) => {
      setDoc(d);
      // A sub's saved language wins unless the link says ?lang=
      const asked = Platform.OS === "web" && new URLSearchParams(window.location.search).get("lang");
      if (!asked && (d?.language === "es" || d?.language === "en")) setLang(d.language);
    }).catch((e) => setDoc({ error: e.message }));
  }, [token]);
  const theme = useMemo(() => makeTheme(doc?.company_slug === "capital" ? "capital" : "fivestar", false), [doc?.company_slug]);
  const s = useMemo(() => makeStyles(theme), [theme]);

  if (!doc) return <View style={s.center}><ActivityIndicator color={theme.primary} /></View>;
  if (doc.error) return <View style={s.center}><Text style={[s.body1, { padding: 24, textAlign: "center" }]}>{doc.error}</Text></View>;

  const isSub = doc.type === "sub_contract";
  const isDone = doc.type === "completion";
  const isQuote = doc.type === "quote";
  const isSubCo = doc.type === "co_signoff";
  const atCost = isSub || isSubCo;
  const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(L.dateLocale, { month: "long", day: "numeric", year: "numeric" });
  const signed = done || !!doc.signed_at;
  const sign = async () => {
    setProblem(null); setBusy(true);
    try {
      await signDocument(token, name, agree, `${Platform.OS === "web" ? navigator.userAgent : Platform.OS} [page:${lang}]`);
      setDone(true);
      getSignRequest(token).then(setDoc).catch(() => {});
    } catch (e: any) { setProblem(e?.message ?? String(e)); }
    finally { setBusy(false); }
  };

  return (
    <ThemeContext.Provider value={theme}>
      <ScrollView style={{ backgroundColor: theme.bg }} contentContainerStyle={{ padding: 16, maxWidth: 720, width: "100%", alignSelf: "center" }}>
        <View style={s.brandBlock}>
          <Text style={s.brandName}>{doc.company}</Text>
          <Text style={s.brandSub}>CSLB #{doc.cslb_license}{doc.company_phone ? ` · ${doc.company_phone}` : ""}</Text>
        </View>
        <View style={[s.rowWrap, { justifyContent: "flex-end" }]}>
          {(["en", "es"] as Lang[]).map((k) => (
            <Pressable key={k} onPress={() => setLang(k)} style={[s.chip, lang === k && s.chipOn]}>
              <Text style={[s.chipText, lang === k && s.chipTextOn]}>{k === "en" ? "English" : "Español"}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={s.eyebrow}>{isQuote ? (lang === "es" ? "Contrato" : "Contract") : isSub ? L.subAgreement : isSubCo ? L.subCo(doc.number) : isDone ? L.walkthrough : L.changeOrder(doc.number)}</Text>
        <Text style={s.title}>{isSub ? doc.subcontractor : doc.title}</Text>
        {isQuote && lang === "es" && <Text style={[s.badge, s.notice]}>El contrato está en inglés. Pida a su vendedor una copia en español antes de firmar si la venta fue en español.</Text>}
        {isQuote && doc.contract && <ContractView s={s} doc={doc.contract} />}
        <Text style={s.muted}>{isSubCo ? `${doc.subcontractor} · ` : doc.client ? `${doc.client} · ` : ""}{doc.project}{doc.address ? ` · ${doc.address}` : ""}</Text>
        {!isSub && doc.reason ? <Text style={[s.body1, { marginTop: 8 }]}>{doc.reason}</Text> : null}

        {isDone && (
          <>
            <Text style={s.h2}>{L.confirming}</Text>
            <View style={s.card}>
              {(doc.statements ?? []).map((t: string, i: number) => <Text key={i} style={[s.body1, { paddingVertical: 4 }]}>• {t}</Text>)}
            </View>
            <Text style={s.h2}>{L.openPunch}</Text>
            <View style={s.card}>
              {(doc.open_punch ?? []).length === 0 ? <Text style={s.body1}>{L.nonePunch}</Text>
                : (doc.open_punch as string[]).map((t, i) => <Text key={i} style={[s.body1, { paddingVertical: 3 }]}>○ {t}</Text>)}
            </View>
            <View style={s.card}>
              <Text style={s.cardTitle}>{L.warranty}</Text>
              <Text style={s.body1}>{L.soft(day(doc.warranty_softscape_until))}</Text>
              <Text style={s.body1}>{L.hard(day(doc.warranty_hardscape_until))}</Text>
              {doc.warranty_url ? <Pressable onPress={() => Linking.openURL(doc.warranty_url)}><Text style={[s.link, { marginTop: 8 }]}>{lang === "es" ? "Leer la garantía completa" : "Read the full warranty"}</Text></Pressable> : null}
            </View>
          </>
        )}
        {!isDone && !isQuote && <Text style={s.h2}>{isSub ? L.scope : L.changes}</Text>}
        {isSubCo && <Text style={s.muted}>{L.subCoNote}</Text>}
        {!isDone && !isQuote && <View style={s.card}>
          {(doc.lines ?? []).map((l: any, i: number) => (
            <View key={i} style={[s.titleRow, { paddingVertical: 8 }]}>
              <View style={{ flex: 1 }}>
                <Text style={s.body1}>{l.description}</Text>
                <Text style={s.muted}>{Number(l.quantity) < 0 ? L.credit : ""}{Math.abs(Number(l.quantity))} {l.unit} × {formatUSD(atCost ? l.unit_cost : l.unit_price)}</Text>
              </View>
              <Text style={s.money}>{formatUSD(Number(l.total))}</Text>
            </View>
          ))}
          <View style={s.divider} />
          <View style={s.titleRow}><Text style={s.cardTitle}>{L.total}</Text><Text style={s.money}>{formatUSD(Number(doc.total))}</Text></View>
          {L.englishRules ? <Text style={[s.muted, { marginTop: 8 }]}>{L.englishRules}</Text> : null}
          {!atCost && <ChangeOrderNotices s={s} doc={doc} />}
        </View>}

        {isSub && (
          <>
            <Text style={s.h2}>{L.schedule}</Text>
            <View style={s.card}>
              {(doc.milestones ?? []).map((m: any, i: number) => (
                <View key={i} style={[s.titleRow, { paddingVertical: 6 }]}><Text style={s.body1}>{m.name}</Text><Text style={s.body1}>{formatUSD(Number(m.amount))}</Text></View>
              ))}
              <Text style={[s.muted, { marginTop: 8 }]}>{L.scheduleNote}</Text>
            </View>
          </>
        )}

        <Text style={s.h2}>{L.sign}</Text>
        {signed ? (
          <View style={[s.card, { borderColor: theme.primary }]}>
            <Text style={s.cardTitle}>{L.signedBy(doc.signer_name || name)}</Text>
            <Text style={s.muted}>{L.thanks(doc.company)}</Text>
          </View>
        ) : (
          <View style={s.card}>
            <Text style={s.body1}>
              {isQuote
                ? `By typing my name below I sign this home improvement contract with ${doc.company}, including the notices above. I understand I may cancel within ${doc.contract?.cancel_days ?? 3} business days as explained in the Notice of Cancellation, and that I can print or save a complete copy of this contract now.`
                : isSub
                ? L.subTerms(doc.subcontractor, doc.company)
                : isSubCo ? L.subCoTerms(doc.subcontractor, doc.company)
                : isDone ? L.doneTerms(doc.company)
                : L.coTerms(doc.company)}
            </Text>
            <TextInput style={[s.input, { flex: 0, marginTop: 12 }]} value={name} onChangeText={setName} placeholder={L.typeName} placeholderTextColor={theme.textMuted} />
            <Pressable onPress={() => setAgree(!agree)} style={{ flexDirection: "row", gap: 10, alignItems: "center", marginTop: 12 }}>
              <View style={[s.checkbox, agree && s.checkboxOn]}>{agree && <Text style={s.checkmark}>✓</Text>}</View>
              <Text style={[s.body1, { flex: 1 }]}>{L.esign}</Text>
            </Pressable>
            {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
            <Pressable style={[s.button, busy && { opacity: 0.6 }]} disabled={busy} onPress={sign}>
              <Text style={s.buttonText}>{busy ? L.signing : L.sign}</Text>
            </Pressable>
          </View>
        )}
        <Text style={[s.muted, { marginTop: 16, fontSize: 12 }]}>{L.records}</Text>
      </ScrollView>
    </ThemeContext.Provider>
  );
}
