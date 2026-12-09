// Project page pieces (Tim, Dec 2026: "I can't see the scope of work on the project... it doesn't flow"):
// - StageBar: Lead > Design > Quote > Sold > Building > Done, with the current step lit.
// - nextStep(): what has to happen next and who owns it.
// - ScopeOfWork: every line of the sold (or proposed) quote grouped by the sub doing it, change orders as their own
//   groups, and the current contract total. Prices are staff-only (the page is staff-only; subs/clients have portals).
import { Fragment } from "react";
import { Text, View } from "react-native";
import { linePrice, sum } from "@fsc/core";
import type { S } from "./styles";
import { useTheme } from "./theme";
import { CO_STATUS_LABEL, type ProjectView, type ScopeLine, type SubOption } from "./data";

const whole = (cents: number) => `${cents < 0 ? "-" : ""}$${Math.abs(Math.round(cents / 100)).toLocaleString("en-US")}`;
const qty = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, "").replace(/\.$/, ""));

export const STAGES = ["Lead", "Design", "Quote", "Sold", "Building", "Done"] as const;
export type Stage = (typeof STAGES)[number];

export function stageOf(p: ProjectView): Stage {
  const st = p.rawStatus;
  if (st === "complete" || st === "warranty") return "Done";
  if (st === "in_progress" || st === "punch_list") return "Building";
  if (st === "sold" || st === "job_walk" || st === "scheduled") return "Sold";
  if (p.design && p.design.status === "active" && !p.design.finalAt) return "Design";
  return "Quote";
}

export interface NextStep { text: string; owner?: string; tone: "good" | "info" | "notice" | "warn" }

export function nextStep(p: ProjectView): NextStep {
  const sales = p.salesperson !== "Unassigned" ? p.salesperson : undefined;
  const pm = p.pm !== "Unassigned" ? p.pm : undefined;
  if (p.rawStatus === "cancelled") return { text: "Cancelled: no further steps", tone: "info" };
  if (p.onHold) return { text: "On hold", owner: pm ?? sales, tone: "notice" };
  const stage = stageOf(p);
  if (stage === "Design") {
    if (!p.design?.designer) return { text: "Offer the design to a designer", owner: sales, tone: "notice" };
    return { text: p.design.conceptAt ? "Final design meeting" : "Preliminary design meeting", owner: p.design.designer, tone: "info" };
  }
  if (stage === "Quote") {
    const sc = p.scope;
    if (!sc || sc.lines.length === 0) return { text: p.design?.finalAt ? "Do the take-off from the final design and build the quote" : "Build the quote", owner: sales, tone: "notice" };
    if (sc.quoteStatus === "draft") return { text: "Send the quote to the client", owner: sales, tone: "notice" };
    if (sc.quoteStatus === "client_signed") return { text: "Client signed: countersign the contract", owner: sales, tone: "warn" };
    return { text: "Quote sent: follow up until it's signed", owner: sales, tone: "info" };
  }
  if (stage === "Sold") {
    if (!pm || p.subs.length === 0) return { text: !pm ? "Assign the PM and sub" : "Assign the sub", owner: "Tim", tone: "warn" };
    const unsigned = p.subs.filter((x) => !x.signed).length;
    if (unsigned) return { text: `Get the sub contract${unsigned > 1 ? "s" : ""} signed (payments on hold)`, owner: pm, tone: "warn" };
    if (!p.jobWalkAt) return { text: "Set the job walk with sales and the sub", owner: pm, tone: "notice" };
    return { text: "Schedule the start", owner: pm, tone: "info" };
  }
  if (stage === "Building") {
    const waiting = p.changeOrders.filter((c) => !c.internal && (c.status === "sent" || c.status === "approved")).length;
    if (waiting) return { text: `${waiting} change order${waiting > 1 ? "s" : ""} waiting on the client's signature`, owner: pm, tone: "notice" };
    if (p.rawStatus === "punch_list") return { text: "Finish the punch list and get the final sign-off", owner: pm, tone: "info" };
    return { text: "Building: keep the client updated", owner: pm, tone: "info" };
  }
  return { text: p.completedAt ? `Complete · warranty from ${new Date(p.completedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : "Complete", owner: pm, tone: "good" };
}

export function StageBar({ s, project, wide }: { s: S; project: ProjectView; wide: boolean }) {
  const theme = useTheme();
  const cancelled = project.rawStatus === "cancelled";
  const cur = STAGES.indexOf(stageOf(project));
  const step = nextStep(project);
  const tone = theme[step.tone];
  return (
    <View style={[s.card, { marginTop: 12 }]}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        {STAGES.map((name, i) => {
          const skipped = name === "Design" && !project.design && i < cur;
          const finished = stageOf(project) === "Done";
          const done = !cancelled && (i < cur || (finished && i === cur)) && !skipped;
          const on = !cancelled && i === cur;
          return (
            <Fragment key={name}>
              {i > 0 && <View style={{ flex: 1, height: 2, marginHorizontal: 4, backgroundColor: i <= cur && !cancelled ? theme.primary : theme.border }} />}
              <View style={{ alignItems: "center", minWidth: wide ? 64 : 40 }}>
                <View style={{
                  width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center",
                  backgroundColor: on || done ? theme.primary : theme.surfaceAlt, borderWidth: on ? 3 : 0, borderColor: theme.primarySoft,
                }}>
                  <Text style={{ color: on || done ? theme.onPrimary : theme.textMuted, fontSize: 11, fontWeight: "700" }}>{done ? "✓" : skipped ? "–" : i + 1}</Text>
                </View>
                <Text numberOfLines={1} style={[s.tdMuted, { marginTop: 4, fontSize: wide ? 12 : 10, color: on ? theme.text : theme.textMuted, fontWeight: on ? "700" : "400" }]}>
                  {name}
                </Text>
              </View>
            </Fragment>
          );
        })}
      </View>
      <View style={{ marginTop: 12, padding: 10, borderRadius: theme.radius.control, backgroundColor: tone.bg }}>
        <Text style={{ color: tone.fg, fontWeight: "700" }}>{cancelled ? "Cancelled" : stageOf(project) === "Done" ? step.text : `Next: ${step.text}`}</Text>
        {step.owner && <Text style={{ color: tone.fg, marginTop: 2 }}>{stageOf(project) === "Done" ? "Warranty: " : "Whose turn: "}{step.owner}</Text>}
      </View>
    </View>
  );
}

function LineRow({ s, l, showPrice, muted }: { s: S; l: ScopeLine; showPrice: boolean; muted?: boolean }) {
  const theme = useTheme();
  const notChosen = l.isOption && !l.optionSelected;
  // Jobber's price book uses $0 "… Title" items as category headers (e.g. "03-000 Irrigation Title"): show them as headings.
  const [first, ...rest] = l.description.split("\n");
  if (linePrice(l) === 0 && /\sTitle\s*$/i.test(first)) {
    return (
      <View style={{ paddingTop: 14, paddingBottom: 4, borderTopWidth: 1, borderTopColor: theme.border, opacity: muted ? 0.55 : 1 }}>
        <Text style={[s.body1, { fontWeight: "700" }]}>{first.replace(/\s+Title\s*$/i, "")}</Text>
        {rest.length > 0 && <Text style={s.tdMuted}>{rest.join("\n")}</Text>}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", paddingVertical: 7, borderTopWidth: 1, borderTopColor: theme.border, opacity: muted || notChosen ? 0.55 : 1 }}>
      <View style={{ flex: 1, paddingRight: 10 }}>
        <Text style={s.body1}>{l.description}</Text>
        <Text style={s.tdMuted}>
          {l.unit === "ls" && l.quantity === 1 ? "Lump sum" : `${qty(l.quantity)} ${l.unit}`}{l.section ? ` · ${l.section}` : ""}{l.isOption ? (l.optionSelected ? " · option, chosen" : " · option, not chosen") : ""}
        </Text>
      </View>
      {showPrice && <Text style={[s.body1, { fontWeight: "600" }]}>{whole(linePrice(l))}</Text>}
    </View>
  );
}

export function ScopeOfWork({ s, project, subs, showPrice }: { s: S; project: ProjectView; subs: SubOption[]; showPrice: boolean }) {
  const theme = useTheme();
  const sc = project.scope;
  const subName = (id?: string) => (id ? subs.find((x) => x.id === id)?.name ?? project.subs.find((x) => x.id === id)?.name ?? "Sub" : "No sub yet");
  if (!sc || sc.lines.length === 0) {
    return (
      <View style={s.card}>
        <Text style={s.cardTitle}>Scope of work</Text>
        <Text style={s.muted}>No quote yet. The scope shows here as soon as the quote has lines.</Text>
      </View>
    );
  }
  const counts = (l: ScopeLine) => !l.isOption || l.optionSelected;
  const original = sum(sc.lines.filter(counts).map(linePrice));
  // Group by sub, in the order subs first appear; "No sub yet" last.
  const order: (string | undefined)[] = [];
  for (const l of sc.lines) if (!order.includes(l.subId)) order.push(l.subId);
  order.sort((a, b) => (a ? 0 : 1) - (b ? 0 : 1));
  const cos = sc.changeOrders;
  const signed = cos.filter((c) => c.status === "client_signed" && !c.internal);
  const pending = cos.filter((c) => c.status !== "client_signed" && !c.internal);
  const coTotal = (c: (typeof cos)[number]) => sum(c.lines.map(linePrice));
  const current = original + sum(signed.map(coTotal));
  const jobberOnly = project.imported && sc.lines.length === 1 && /^Jobber (quote|job) #/.test(sc.lines[0].description);

  return (
    <View>
      <View style={s.card}>
        <View style={s.titleRow}>
          <Text style={s.cardTitle}>Scope of work</Text>
          <Text style={[s.badge, { marginTop: 0 }, sc.sold ? s.good : s.notice]}>{sc.sold ? "Sold" : sc.quoteStatus === "sent" ? "Proposed · sent" : "Proposed · draft"}</Text>
        </View>
        {jobberOnly && (
          <Text style={[s.badge, s.info]}>Brought over from Jobber as one line. The item-by-item scope from Jobber is being added.</Text>
        )}
        {order.map((subId) => {
          const lines = sc.lines.filter((l) => l.subId === subId);
          return (
            <View key={subId ?? "none"} style={{ marginTop: 12 }}>
              <View style={s.titleRow}>
                <Text style={[s.statLabel, { color: subId ? theme.text : theme.textMuted }]}>{subName(subId)}</Text>
                {showPrice && <Text style={s.tdMuted}>{whole(sum(lines.filter(counts).map(linePrice)))}</Text>}
              </View>
              {lines.map((l, i) => <LineRow key={l.id || i} s={s} l={l} showPrice={showPrice} />)}
            </View>
          );
        })}
      </View>

      {cos.map((c) => {
        const isSigned = c.status === "client_signed";
        return (
          <View key={c.id} style={[s.card, !isSigned && { opacity: 0.85 }]}>
            <View style={s.titleRow}>
              <Text style={[s.cardTitle, { flex: 1, paddingRight: 8 }]}>Change order {c.number}: {c.title}</Text>
              <Text style={[s.badge, { marginTop: 0, flexShrink: 0 }, isSigned ? s.good : s.notice]}>{c.internal ? "Internal" : CO_STATUS_LABEL[c.status]}</Text>
            </View>
            {!isSigned && !c.internal && <Text style={s.tdMuted}>Not in the total until the client signs.</Text>}
            {c.lines.map((l, i) => (
              <View key={l.id || i}>
                <LineRow s={s} l={l} showPrice={showPrice && !c.internal} muted={!isSigned} />
                {l.subId && <Text style={[s.tdMuted, { marginTop: -4, marginBottom: 4 }]}>{subName(l.subId)}</Text>}
              </View>
            ))}
          </View>
        );
      })}

      {showPrice && (
        <View style={[s.card, { backgroundColor: theme.primarySoft }]}>
          <View style={s.titleRow}><Text style={s.body1}>Original contract</Text><Text style={s.body1}>{whole(original)}</Text></View>
          {signed.length > 0 && (
            <View style={s.titleRow}><Text style={s.body1}>Signed change orders ({signed.length})</Text><Text style={s.body1}>{whole(sum(signed.map(coTotal)))}</Text></View>
          )}
          <View style={[s.titleRow, { marginTop: 6 }]}>
            <Text style={[s.cardTitle, { marginBottom: 0 }]}>{sc.sold ? "Current contract" : "Quote total"}</Text>
            <Text style={[s.cardTitle, { marginBottom: 0 }]}>{whole(current)}</Text>
          </View>
          {pending.length > 0 && <Text style={s.tdMuted}>{pending.length} change order{pending.length > 1 ? "s" : ""} waiting ({whole(sum(pending.map(coTotal)))}) not included.</Text>}
        </View>
      )}
    </View>
  );
}
