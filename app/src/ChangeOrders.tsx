// Change orders across every project the signed-in person can see (one company at a time).
// Change orders are written from the project page; this page is the list for follow-up.
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { S } from "./styles";
import { CO_STATUS_LABEL, type ChangeOrderView, type ProjectView } from "./data";

type Filter = "open" | "review" | "signed" | "all";
const FILTERS: [Filter, string][] = [["open", "Open"], ["review", "Needs owner review"], ["signed", "Client signed"], ["all", "All"]];
const whole = (cents: number) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const costPct = (c: ChangeOrderView) => (c.price > 0 ? `${((c.cost / c.price) * 100).toFixed(1)}%` : "–");
const coTitle = (c: ChangeOrderView) => `CO ${c.number}: ${c.title.replace(/^CO\s*\d+\s*[:.-]\s*/i, "")}`;
const isOpen = (c: ChangeOrderView) => c.status === "draft" || c.status === "approved" || c.status === "sent";
const needsReview = (c: ChangeOrderView) => c.flagged && !c.reviewed && c.status !== "void";

export function ChangeOrdersPage({ s, projects, wide, onOpenProject, hideTitle }:
  { s: S; projects: ProjectView[]; wide: boolean; onOpenProject: (id: string) => void; hideTitle?: boolean }) {
  const [filter, setFilter] = useState<Filter>("open");
  const all = projects.flatMap((p) => p.changeOrders.map((c) => ({ p, c })));
  const match = (c: ChangeOrderView) =>
    filter === "open" ? isOpen(c) : filter === "review" ? needsReview(c) : filter === "signed" ? c.status === "client_signed" : true;
  const rows = all.filter(({ c }) => match(c)).sort((a, b) => a.p.client.localeCompare(b.p.client) || a.c.number - b.c.number);
  const count = (f: Filter) => all.filter(({ c }) => (f === "open" ? isOpen(c) : f === "review" ? needsReview(c) : f === "signed" ? c.status === "client_signed" : true)).length;
  const openTotal = all.filter(({ c }) => isOpen(c)).reduce((t, { c }) => t + c.price, 0);

  const flags = (c: ChangeOrderView) => (
    <View style={[s.rowWrap, { gap: 6 }]}>
      {c.internal && <Text style={[s.badge, s.info]}>Internal</Text>}
      {needsReview(c) && <Text style={[s.badge, s.warn]}>Owner review</Text>}
    </View>
  );

  return (
    <View>
      {!hideTitle && <Text style={s.title}>Change orders</Text>}
      <Text style={[s.muted, { marginBottom: 12 }]}>
        {count("open")} open ({whole(openTotal)}) · {count("review")} waiting on owner review. To write a new one, open the project and tap + New change order.
      </Text>
      <View style={[s.rowWrap, { marginBottom: 16 }]}>
        {FILTERS.map(([f, label]) => (
          <Pressable key={f} onPress={() => setFilter(f)} style={[s.chip, filter === f && s.chipOn]}>
            <Text style={[s.chipText, filter === f && s.chipTextOn]}>{label} · {count(f)}</Text>
          </Pressable>
        ))}
      </View>
      {rows.length === 0 && <Text style={[s.muted, { padding: 16 }]}>No change orders here.</Text>}
      {wide ? (
        rows.length > 0 && (
          <View style={s.table}>
            <View style={[s.tr, s.thRow]}>
              {([["Client · project", 2.2, "left"], ["Change order", 2.4, "left"], ["Status", 1.2, "left"], ["PM", 1.1, "left"],
                ["Price", 0.9, "right"], ["Cost", 0.7, "right"], ["", 1.2, "left"]] as [string, number, "left" | "right"][]).map(([l, flex, align], i) => (
                <Text key={i} style={[s.th, { flex, textAlign: align }]}>{l}</Text>
              ))}
            </View>
            {rows.map(({ p, c }) => (
              <Pressable key={c.id} onPress={() => onOpenProject(p.id)} style={({ hovered }: any) => [s.tr, hovered && s.trHover]}>
                <View style={{ flex: 2.2 }}>
                  <Text style={s.tdStrong} numberOfLines={1}>{p.client}</Text>
                  <Text style={s.tdMuted} numberOfLines={1}>{p.name}{p.city ? ` · ${p.city}` : ""}</Text>
                </View>
                <Text style={[s.td, { flex: 2.4 }]} numberOfLines={2}>{coTitle(c)}</Text>
                <View style={{ flex: 1.2, alignItems: "flex-start" }}><Text style={s.statusPill} numberOfLines={1}>{CO_STATUS_LABEL[c.status]}</Text></View>
                <Text style={[s.td, { flex: 1.1 }]} numberOfLines={1}>{p.pm}</Text>
                <Text style={[s.tdStrong, { flex: 0.9, textAlign: "right" }]}>{whole(c.price)}</Text>
                <Text style={[s.td, { flex: 0.7, textAlign: "right" }]}>{costPct(c)}</Text>
                <View style={{ flex: 1.2, paddingLeft: 12 }}>{flags(c)}</View>
              </Pressable>
            ))}
          </View>
        )
      ) : (
        rows.map(({ p, c }) => (
          <Pressable key={c.id} onPress={() => onOpenProject(p.id)} style={s.card}>
            <View style={s.titleRow}>
              <Text style={[s.cardTitle, { flex: 1 }]} numberOfLines={1}>{p.client}</Text>
              <Text style={s.money}>{whole(c.price)}</Text>
            </View>
            <Text style={s.muted} numberOfLines={2}>{coTitle(c)}</Text>
            <View style={[s.rowWrap, { gap: 6, marginTop: 8, alignItems: "center" }]}>
              <Text style={s.statusPill}>{CO_STATUS_LABEL[c.status]}</Text>
              <Text style={s.muted}>Cost {costPct(c)} · PM {p.pm}</Text>
              {flags(c)}
            </View>
          </Pressable>
        ))
      )}
    </View>
  );
}
