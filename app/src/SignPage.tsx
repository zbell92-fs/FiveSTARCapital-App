// Public signing page: /sign/<token>. No login. Subs see their contract at cost; clients see the change order at price.
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { formatUSD } from "@fsc/core";
import { getSignRequest, signDocument } from "./data";
import { makeTheme, ThemeContext } from "./theme";
import { makeStyles } from "./styles";

export function SignPage({ token }: { token: string }) {
  const [doc, setDoc] = useState<Record<string, any> | null>(null);
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => { getSignRequest(token).then(setDoc).catch((e) => setDoc({ error: e.message })); }, [token]);
  const theme = useMemo(() => makeTheme(doc?.company_slug === "capital" ? "capital" : "fivestar", false), [doc?.company_slug]);
  const s = useMemo(() => makeStyles(theme), [theme]);

  if (!doc) return <View style={s.center}><ActivityIndicator color={theme.primary} /></View>;
  if (doc.error) return <View style={s.center}><Text style={[s.body1, { padding: 24, textAlign: "center" }]}>{doc.error}</Text></View>;

  const isSub = doc.type === "sub_contract";
  const isDone = doc.type === "completion";
  const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  const signed = done || !!doc.signed_at;
  const sign = async () => {
    setProblem(null); setBusy(true);
    try {
      await signDocument(token, name, agree, Platform.OS === "web" ? navigator.userAgent : Platform.OS);
      setDone(true);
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
        <Text style={s.eyebrow}>{isSub ? "Subcontract agreement" : isDone ? "Final walkthrough" : `Change order ${doc.number}`}</Text>
        <Text style={s.title}>{isSub ? doc.subcontractor : doc.title}</Text>
        <Text style={s.muted}>{doc.client} · {doc.project}{doc.address ? ` · ${doc.address}` : ""}</Text>
        {!isSub && doc.reason ? <Text style={[s.body1, { marginTop: 8 }]}>{doc.reason}</Text> : null}

        {isDone && (
          <>
            <Text style={s.h2}>What you're confirming</Text>
            <View style={s.card}>
              {(doc.statements ?? []).map((t: string, i: number) => <Text key={i} style={[s.body1, { paddingVertical: 4 }]}>• {t}</Text>)}
            </View>
            <Text style={s.h2}>Open punch list items</Text>
            <View style={s.card}>
              {(doc.open_punch ?? []).length === 0 ? <Text style={s.body1}>None. Everything is finished.</Text>
                : (doc.open_punch as string[]).map((t, i) => <Text key={i} style={[s.body1, { paddingVertical: 3 }]}>○ {t}</Text>)}
            </View>
            <View style={s.card}>
              <Text style={s.cardTitle}>Your warranty</Text>
              <Text style={s.body1}>Plants and softscape: through {day(doc.warranty_softscape_until)}</Text>
              <Text style={s.body1}>Hardscape, irrigation and lighting: through {day(doc.warranty_hardscape_until)}</Text>
            </View>
          </>
        )}
        {!isDone && <Text style={s.h2}>{isSub ? "Scope of work" : "Changes"}</Text>}
        {!isDone && <View style={s.card}>
          {(doc.lines ?? []).map((l: any, i: number) => (
            <View key={i} style={[s.titleRow, { paddingVertical: 8 }]}>
              <View style={{ flex: 1 }}>
                <Text style={s.body1}>{l.description}</Text>
                <Text style={s.muted}>{Number(l.quantity) < 0 ? "Credit · " : ""}{Math.abs(Number(l.quantity))} {l.unit} × {formatUSD(isSub ? l.unit_cost : l.unit_price)}</Text>
              </View>
              <Text style={s.money}>{formatUSD(Number(l.total))}</Text>
            </View>
          ))}
          <View style={s.divider} />
          <View style={s.titleRow}><Text style={s.cardTitle}>Total</Text><Text style={s.money}>{formatUSD(Number(doc.total))}</Text></View>
        </View>}

        {isSub && (
          <>
            <Text style={s.h2}>Payment schedule</Text>
            <View style={s.card}>
              {(doc.milestones ?? []).map((m: any, i: number) => (
                <View key={i} style={[s.titleRow, { paddingVertical: 6 }]}><Text style={s.body1}>{m.name}</Text><Text style={s.body1}>{formatUSD(Number(m.amount))}</Text></View>
              ))}
              <Text style={[s.muted, { marginTop: 8 }]}>Each payment is released when that milestone is complete and approved. Payments can't be released until this agreement is signed.</Text>
            </View>
          </>
        )}

        <Text style={s.h2}>Sign</Text>
        {signed ? (
          <View style={[s.card, { borderColor: theme.primary }]}>
            <Text style={s.cardTitle}>✓ Signed{doc.signer_name || name ? ` by ${doc.signer_name || name}` : ""}</Text>
            <Text style={s.muted}>Thank you. {doc.company} has been notified. You can close this page.</Text>
          </View>
        ) : (
          <View style={s.card}>
            <Text style={s.body1}>
              {isSub
                ? `By signing, ${doc.subcontractor} agrees to perform the scope above for the total shown, on the payment schedule above, in a workmanlike manner and in line with ${doc.company}'s subcontractor terms, including holding a valid license and insurance.`
                : isDone ? `By signing, I confirm the statements above about my project with ${doc.company}.`
                : `By signing, I approve this change to my contract with ${doc.company}. The total above is added to (or credited against) my contract and is due as agreed.`}
            </Text>
            <TextInput style={[s.input, { flex: 0, marginTop: 12 }]} value={name} onChangeText={setName} placeholder="Type your full name" placeholderTextColor={theme.textMuted} />
            <Pressable onPress={() => setAgree(!agree)} style={{ flexDirection: "row", gap: 10, alignItems: "center", marginTop: 12 }}>
              <View style={[s.checkbox, agree && s.checkboxOn]}>{agree && <Text style={s.checkmark}>✓</Text>}</View>
              <Text style={[s.body1, { flex: 1 }]}>I agree to sign electronically, and my typed name is my signature.</Text>
            </Pressable>
            {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
            <Pressable style={[s.button, busy && { opacity: 0.6 }]} disabled={busy} onPress={sign}>
              <Text style={s.buttonText}>{busy ? "Signing…" : "Sign"}</Text>
            </Pressable>
          </View>
        )}
        <Text style={[s.muted, { marginTop: 16, fontSize: 12 }]}>Signed records include the date, time, name and device for verification.</Text>
      </ScrollView>
    </ThemeContext.Provider>
  );
}
