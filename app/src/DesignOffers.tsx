// Design job offers and designer payments (Tim's process steps 7-11).
// - OfferDesignBox: on the project's Design tab, sales picks designers (with how many designs each has going)
//   and offers the job. The first designer to accept gets it; Tim and the salesperson are told automatically.
// - MyDesignOffersList: the designer's Home card with Accept / Decline.
// - DesignPaymentBox: the designer records design money they collected (from the Designs board).
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import type { S } from "./styles";
import { useTheme } from "./theme";
import {
  designerWorkload, designOffersFor, myDesignOffers, offerDesignJob, respondDesignOffer,
  type DesignerLoad, type DesignOffer, type DesignRow, type MyDesignOffer,
} from "./hubData";
import { recordDesignPayment } from "./moneyData";

const whole = (cents: number) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const STATUS_LABEL: Record<DesignOffer["status"], string> = { offered: "Waiting for answer", accepted: "Accepted", declined: "Declined", withdrawn: "Withdrawn" };
const METHODS: [string, string][] = [["check", "Check"], ["card", "Card"], ["ach", "ACH"]];

export function OfferDesignBox({ s, projectId, companyId, onAccepted }: {
  s: S; projectId: string; companyId: string; onAccepted?: (designerId: string) => void;
}) {
  const theme = useTheme();
  const [loads, setLoads] = useState<DesignerLoad[] | null>(null);
  const [offers, setOffers] = useState<DesignOffer[]>([]);
  const [picked, setPicked] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [l, o] = await Promise.all([designerWorkload(companyId), designOffersFor(projectId)]);
      setLoads(l); setOffers(o);
      const acc = o.find((x) => x.status === "accepted");
      if (acc) onAccepted?.(acc.designerId);
    } catch (e: any) { setProblem(e?.message ?? String(e)); setLoads((x) => x ?? []); }
  }, [projectId, companyId]);
  useEffect(() => { load(); }, [load]);

  if (!loads) return <ActivityIndicator color={theme.primary} />;
  const accepted = offers.find((o) => o.status === "accepted");
  const open = new Set(offers.filter((o) => o.status === "offered").map((o) => o.designerId));
  const send = async () => {
    setProblem(null); setToast(null);
    if (picked.length === 0) { setProblem("Pick at least one designer."); return; }
    try {
      for (const d of picked) await offerDesignJob(projectId, d, note.trim());
      setToast(picked.length === 1 ? "Offer sent. The designer sees it on their Home page." : `Offer sent to ${picked.length} designers. The first to accept gets it.`);
      setPicked([]); setNote(""); await load();
    } catch (e: any) { setProblem(e?.message ?? String(e)); }
  };

  return (
    <View style={s.card}>
      <Text style={s.cardTitle}>{accepted ? `${accepted.designer} is designing this` : "Offer the design job"}</Text>
      {!accepted && (
        <Text style={s.muted}>Pick one or more designers. The first to accept gets the job, the others are withdrawn, and Tim is told automatically.</Text>
      )}
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
      {toast && <Text style={[s.badge, s.good]}>✓ {toast}</Text>}
      {offers.length > 0 && (
        <View style={{ marginTop: 6 }}>
          {offers.map((o) => (
            <Text key={o.id} style={s.tdMuted}>
              {o.designer}: {STATUS_LABEL[o.status]}{o.respondedAt ? ` ${day(o.respondedAt)}` : ` (offered ${day(o.createdAt)})`}
              {o.responseNote ? ` · "${o.responseNote}"` : ""}
            </Text>
          ))}
        </View>
      )}
      {!accepted && (
        <>
          <Text style={[s.statLabel, { marginTop: 10 }]}>Designers</Text>
          <View style={s.rowWrap}>
            {loads.length === 0 && <Text style={s.muted}>No active designers for this company.</Text>}
            {loads.map((d) => {
              const on = picked.includes(d.designerId);
              const waiting = open.has(d.designerId);
              return (
                <Pressable key={d.designerId} disabled={waiting}
                  onPress={() => setPicked((p) => (on ? p.filter((x) => x !== d.designerId) : [...p, d.designerId]))}
                  style={[s.chip, { marginTop: 6 }, on && s.chipOn, waiting && { opacity: 0.5 }]}>
                  <Text style={[s.chipText, on && s.chipTextOn]}>
                    {d.name} · {d.activeDesigns} going{d.openOffers ? ` · ${d.openOffers} offer${d.openOffers === 1 ? "" : "s"}` : ""}{waiting ? " · offered" : ""}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput style={[s.input, { marginTop: 8 }]} value={note} onChangeText={setNote} placeholder="Note for the designer (scope, timing)" placeholderTextColor={theme.textMuted} />
          <Pressable style={[s.button, { alignSelf: "flex-start" }]} onPress={send}>
            <Text style={s.buttonText}>Send offer</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

export function MyDesignOffersList({ s, onChanged }: { s: S; onChanged?: () => void }) {
  const theme = useTheme();
  const [offers, setOffers] = useState<MyDesignOffer[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const load = useCallback(async () => {
    try { setOffers(await myDesignOffers()); } catch (e: any) { setProblem(e?.message ?? String(e)); setOffers((x) => x ?? []); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const answer = async (o: MyDesignOffer, accept: boolean) => {
    setProblem(null); setToast(null);
    try {
      await respondDesignOffer(o.id, accept);
      setToast(accept ? `You have ${o.client}'s design. Tim and ${o.offeredBy ?? "sales"} were told.` : "Declined. Sales was told.");
      await load(); onChanged?.();
    } catch (e: any) { setProblem(e?.message ?? String(e)); }
  };
  if (!offers) return <ActivityIndicator color={theme.primary} />;
  return (
    <View>
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
      {toast && <Text style={[s.badge, s.good]}>✓ {toast}</Text>}
      {offers.length === 0 && <Text style={s.muted}>No design jobs waiting for an answer.</Text>}
      {offers.map((o) => (
        <View key={o.id} style={s.card}>
          <Text style={s.body1}>{o.client}{o.city ? ` · ${o.city}` : ""}</Text>
          <Text style={s.muted}>{o.project} · offered by {o.offeredBy ?? "sales"} {day(o.createdAt)}</Text>
          {o.note ? <Text style={s.tdMuted}>"{o.note}"</Text> : null}
          <View style={[s.row, { marginVertical: 0 }]}>
            <Pressable style={[s.button, { marginTop: 8 }]} onPress={() => answer(o, true)}><Text style={s.buttonText}>Accept</Text></Pressable>
            <Pressable style={[s.button, s.buttonGhost, { marginTop: 8 }]} onPress={() => answer(o, false)}><Text style={s.buttonGhostText}>Decline</Text></Pressable>
          </View>
        </View>
      ))}
    </View>
  );
}

// Next unpaid stage of a design contract: 10% deposit, 50% concept, 40% final.
function nextDue(d: DesignRow): { stage: "deposit" | "concept" | "final"; label: string; amount: number } | null {
  const order: ["deposit" | "concept" | "final", string][] = [["deposit", "Deposit"], ["concept", "Concept"], ["final", "Final"]];
  for (const [stage, label] of order) {
    const left = d.due[stage] - d.paid[stage];
    if (left > 0) return { stage, label, amount: left };
  }
  return null;
}

export function DesignPaymentBox({ s, d, onDone }: { s: S; d: DesignRow; onDone: () => void }) {
  const theme = useTheme();
  const next = nextDue(d);
  const [method, setMethod] = useState("check");
  const [amount, setAmount] = useState(next ? String(Math.round(next.amount / 100)) : "");
  const [problem, setProblem] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  if (!next) return <Text style={[s.badge, s.good]}>Design contract paid in full.</Text>;
  const record = async () => {
    setProblem(null); setToast(null);
    const cents = Math.round(Number(amount) * 100);
    if (!(cents > 0)) { setProblem("Enter the amount you received."); return; }
    try { await recordDesignPayment(d.projectId, d.designId, next.stage, cents, method); setToast(`${next.label} payment recorded`); onDone(); }
    catch (e: any) { setProblem(e?.message ?? String(e)); }
  };
  return (
    <View style={{ marginTop: 8 }}>
      <Text style={s.statLabel}>Record money you collected · {next.label} {whole(next.amount)} due</Text>
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
      {toast && <Text style={[s.badge, s.good]}>✓ {toast}</Text>}
      <View style={s.rowWrap}>
        {METHODS.map(([k, l]) => (
          <Pressable key={k} onPress={() => setMethod(k)} style={[s.chip, { marginTop: 6 }, method === k && s.chipOn]}>
            <Text style={[s.chipText, method === k && s.chipTextOn]}>{l}</Text>
          </Pressable>
        ))}
      </View>
      <View style={s.row}>
        <TextInput style={s.input} keyboardType="numeric" value={amount} onChangeText={setAmount} placeholder="Amount ($)" placeholderTextColor={theme.textMuted} />
        <Pressable style={[s.button, { marginTop: 0 }]} onPress={record}><Text style={s.buttonText}>Record payment</Text></Pressable>
      </View>
    </View>
  );
}
