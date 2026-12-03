// Quote builder: sections of price-book lines, options, exclusions, payment schedule, then mark sold.
import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import { cslbMaxDeposit, formatUSD, totals, type PricedLine } from "@fsc/core";
import type { S } from "./styles";
import { useTheme } from "./theme";
import type { PriceBookItem } from "./sampleData";
import { markQuoteSent } from "./leadsData";
import { createSignLink, loadContract, loadQuote, loadReadiness, markQuoteSold, saveQuote, type ProjectView, type QLine, type QMilestone, type QuoteDraft, type ReadinessItem, type SubOption } from "./data";
import { ContractView } from "./Contract";

const whole = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const pct = (v: number | null) => (v === null ? "–" : `${(v * 100).toFixed(1)}%`);
const key = () => `k${Math.random().toString(36).slice(2, 10)}`;

const SECTION_PRESETS = ["Front Yard", "Backyard", "Hardscape", "Softscape", "Irrigation", "Lighting", "Demo"];
const STANDARD_EXCLUSIONS = [
  "Plumbing and electrical work (by client's licensed contractor)",
  "Permit and HOA fees (billed to client)",
  "Repair of unmarked private utilities or irrigation outside the work area",
  "Removal of buried debris, rock or concrete not visible at the job walk",
  "Soil import or grading beyond what is listed",
  "Plant replacement after the warranty period or from lack of watering",
];

// California home improvement contract items (B&P 7159 etc.): confirmed before a quote can be marked sold.

const asPriced = (l: QLine): PricedLine => ({ id: l.key, description: l.description, quantity: l.quantity, unit: l.unit,
  unitCost: l.unitCost, unitPrice: l.unitPrice, isOption: l.isOption, optionSelected: l.optionSelected });

export function QuoteBuilder({ s, project, priceBook, subs, canSave, onBack, onSold }: {
  s: S; project: ProjectView; priceBook: PriceBookItem[]; subs: SubOption[]; canSave: boolean;
  onBack: () => void; onSold: () => void;
}) {
  const theme = useTheme();
  const [d, setD] = useState<QuoteDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null);
  const [confirmSold, setConfirmSold] = useState(false);
  const [ready, setReady] = useState<ReadinessItem[] | null>(null);
  const [contract, setContract] = useState<any | null>(null);
  const [signLink, setSignLink] = useState<string | null>(null);
  const refreshReady = (id?: string) => { if (id && canSave) loadReadiness(id).then(setReady).catch(() => setReady(null)); };
  useEffect(() => { refreshReady(d?.quoteId); }, [d?.quoteId]);

  useEffect(() => {
    if (!canSave) { setD({ status: "new", sections: [{ key: key(), name: "Backyard", lines: [] }], exclusions: [], milestones: [] }); return; }
    loadQuote(project.id).then((q) => setD(q.sections.length ? q : { ...q, sections: [{ key: key(), name: "Backyard", lines: [] }] }))
      .catch((e) => setMsg({ text: e.message, bad: true }));
  }, [project.id, canSave]);

  const allLines = useMemo(() => (d ? d.sections.flatMap((x) => x.lines) : []), [d]);
  const t = totals(allLines.map(asPriced));
  const scheduled = d ? d.milestones.reduce((a, m) => a + m.amount, 0) : 0;
  const locked = d?.status === "countersigned" || d?.status === "client_signed";

  if (!d) return <View style={{ padding: 40 }}><ActivityIndicator color={theme.primary} />{msg && <Text style={[s.badge, s.warn]}>{msg.text}</Text>}</View>;

  const update = (fn: (x: QuoteDraft) => void) => { const copy: QuoteDraft = JSON.parse(JSON.stringify(d)); fn(copy); setD(copy); setMsg(null); };
  const deposit = d.milestones.find((m) => m.isDeposit);
  const maxDeposit = cslbMaxDeposit(t.price);

  const autoSchedule = () => update((x) => {
    const dep = Math.min(maxDeposit, x.milestones.find((m) => m.isDeposit)?.amount ?? maxDeposit);
    const others = x.milestones.filter((m) => !m.isDeposit);
    const base: QMilestone[] = others.length ? others : [{ key: key(), name: "Completion", amount: 0, isDeposit: false }];
    const rest = t.price - dep;
    const each = Math.floor(rest / base.length);
    base.forEach((m, i) => { m.amount = i === base.length - 1 ? rest - each * (base.length - 1) : each; });
    x.milestones = [{ key: x.milestones.find((m) => m.isDeposit)?.key ?? key(), name: "Deposit", amount: dep, isDeposit: true }, ...base];
  });

  const save = async (): Promise<string | null> => {
    setBusy(true); setMsg(null);
    try {
      const id = await saveQuote(project.id, d);
      const fresh = await loadQuote(project.id);
      setD(fresh); refreshReady(id); if (contract) setContract(await loadContract(id));
      setMsg({ text: "Quote saved", bad: false });
      return id;
    } catch (e: any) { setMsg({ text: e?.message ?? String(e), bad: true }); return null; }
    finally { setBusy(false); }
  };

  const sell = async () => {
    const id = locked ? d.quoteId ?? null : await save();
    if (!id) return;
    setBusy(true);
    try { await markQuoteSold(id); onSold(); }
    catch (e: any) { setMsg({ text: e?.message ?? String(e), bad: true }); setConfirmSold(false); }
    finally { setBusy(false); }
  };

  return (
    <View style={{ maxWidth: 980 }}>
      <Pressable onPress={onBack}><Text style={s.crumb}>‹ Back to project</Text></Pressable>
      <View style={[s.titleRow, { marginTop: 6 }]}>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>{locked ? "Sold quote" : "Quote"}</Text>
          <Text style={s.muted}>{project.client} · {project.name}</Text>
        </View>
        <Text style={[s.statusPill]}>{d.status === "countersigned" ? "Signed & countersigned" : d.status === "client_signed" ? "Client signed: countersign" : d.status === "sent" ? "Sent to client" : d.quoteId ? "Draft" : "New"}</Text>
      </View>
      {!locked && d.status === "sent" && d.sentAt && (() => {
        const days = Math.floor((Date.now() - new Date(d.sentAt).getTime()) / 86400000);
        return days > 30 ? <Text style={[s.badge, s.warn]}>Expired: sent {days} days ago. Prices are good for 30 days; re-check costs before selling.{days > 75 ? ` It closes as lost at 90 days.` : ""}</Text>
          : <Text style={[s.badge, s.notice]}>Prices good for {30 - days} more day{30 - days === 1 ? "" : "s"} (sent {days} day{days === 1 ? "" : "s"} ago).</Text>;
      })()}

      <View style={[s.statRow, { flexWrap: "wrap" }]}>
        <View style={[s.hero, { flex: 1.2, minWidth: 200, marginBottom: 0 }]}>
          <Text style={s.heroLabel}>Contract</Text>
          <Text style={s.heroValue} numberOfLines={1} adjustsFontSizeToFit>{whole(t.price)}</Text>
          <Text style={s.heroSub}>{allLines.filter((l) => l.isOption && !l.optionSelected).length} option(s) not chosen</Text>
        </View>
        <View style={[s.stat, { minWidth: 140 }]}><Text style={s.statLabel}>Sub cost</Text><Text style={s.statValue}>{whole(t.cost)}</Text></View>
        <View style={[s.stat, { minWidth: 140 }]}>
          <Text style={s.statLabel}>Job cost</Text>
          <Text style={[s.statValue, (t.costPct ?? 0) > 0.6 && { color: theme.warn.fg }]}>{pct(t.costPct)}</Text>
          {(t.costPct ?? 0) > 0.6 && <Text style={[s.statLabel, { color: theme.warn.fg, fontWeight: "700" }]}>Over 60%: commission docked</Text>}
        </View>
      </View>

      {d.sections.map((sec, si) => {
        const secTotal = totals(sec.lines.map(asPriced)).price;
        return (
          <View key={sec.key} style={[s.card, { marginTop: 8 }]}>
            <View style={s.titleRow}>
              <TextInput editable={!locked} style={[s.cardTitle, { flex: 1, padding: 0 }]} value={sec.name}
                onChangeText={(v) => update((x) => { x.sections[si]!.name = v; })} />
              <Text style={s.money}>{whole(secTotal)}</Text>
            </View>
            {sec.lines.map((l, li) => (
              <LineRow key={l.key} s={s} l={l} subs={subs} milestones={d.milestones} locked={locked}
                onChange={(fn) => update((x) => fn(x.sections[si]!.lines[li]!))}
                onRemove={() => update((x) => { x.sections[si]!.lines.splice(li, 1); })} />
            ))}
            {!locked && <AddLine s={s} priceBook={priceBook} subs={subs} project={project}
              onAdd={(line) => update((x) => { x.sections[si]!.lines.push(line); })} />}
            {!locked && d.sections.length > 1 && (
              <Pressable onPress={() => update((x) => { x.sections.splice(si, 1); })}><Text style={[s.link, { marginTop: 8, marginBottom: 0 }]}>Remove section</Text></Pressable>
            )}
          </View>
        );
      })}
      {!locked && (
        <View style={s.rowWrap}>
          {SECTION_PRESETS.filter((p) => !d.sections.some((x) => x.name === p)).map((p) => (
            <Pressable key={p} onPress={() => update((x) => { x.sections.push({ key: key(), name: p, lines: [] }); })} style={[s.chip, { marginTop: 6 }]}>
              <Text style={s.chipText}>+ {p}</Text>
            </Pressable>
          ))}
        </View>
      )}

      <Text style={s.h2}>Exclusions</Text>
      <View style={s.card}>
        {[...STANDARD_EXCLUSIONS, ...d.exclusions.filter((e) => !STANDARD_EXCLUSIONS.includes(e))].map((e) => {
          const on = d.exclusions.includes(e);
          return (
            <Pressable key={e} disabled={locked} onPress={() => update((x) => { x.exclusions = on ? x.exclusions.filter((y) => y !== e) : [...x.exclusions, e]; })}
              style={{ flexDirection: "row", gap: 10, alignItems: "center", paddingVertical: 6 }}>
              <View style={[s.checkbox, on && s.checkboxOn]}>{on && <Text style={s.checkmark}>✓</Text>}</View>
              <Text style={[s.body1, { flex: 1 }]}>{e}</Text>
            </Pressable>
          );
        })}
        {!locked && <CustomExclusion s={s} onAdd={(e) => update((x) => { x.exclusions.push(e); })} />}
      </View>

      <Text style={s.h2}>Payment schedule</Text>
      <View style={s.card}>
        {d.milestones.map((m, mi) => (
          <View key={m.key}>
          <View style={[s.row, { alignItems: "center" }]}>
            <TextInput editable={!locked && !m.isDeposit} style={[s.input, { flex: 2 }]} value={m.name}
              onChangeText={(v) => update((x) => { x.milestones[mi]!.name = v; })} placeholder="Milestone (e.g. Concrete Pour)" placeholderTextColor={theme.textMuted} />
            <TextInput editable={!locked} style={[s.input, { flex: 1 }]} keyboardType="numeric" value={String(m.amount / 100)}
              onChangeText={(v) => update((x) => { x.milestones[mi]!.amount = Math.round((Number(v.replace(/[^0-9.]/g, "")) || 0) * 100); })} />
            {!locked && <Pressable onPress={() => update((x) => { x.milestones.splice(mi, 1); })}><Text style={s.link}>✕</Text></Pressable>}
          </View>
          {!m.isDeposit && (
            <TextInput editable={!locked} style={[s.input, { marginTop: 4, marginBottom: 6 }]} value={m.description ?? ""}
              onChangeText={(v) => update((x) => { x.milestones[mi]!.description = v; })}
              placeholder="Work in this phase (blank = the lines paid at this milestone)" placeholderTextColor={theme.textMuted} />
          )}
          </View>
        ))}
        {deposit && deposit.amount > maxDeposit && <Text style={[s.badge, s.warn]}>Deposit is over the CSLB limit of {formatUSD(maxDeposit)} (10%, max $1,000)</Text>}
        <View style={[s.titleRow, { marginTop: 8 }]}>
          <Text style={[s.body1, scheduled !== t.price && { color: theme.warn.fg, fontWeight: "700" }]}>
            Scheduled {whole(scheduled)} of {whole(t.price)}{scheduled !== t.price ? ` · ${whole(t.price - scheduled)} left to schedule` : " ✓"}
          </Text>
        </View>
        {!locked && (
          <View style={s.rowWrap}>
            {!deposit && <Pressable onPress={() => update((x) => { x.milestones.unshift({ key: key(), name: "Deposit", amount: maxDeposit, isDeposit: true }); })} style={[s.chip, { marginTop: 8 }]}><Text style={s.chipText}>+ CSLB deposit ({formatUSD(maxDeposit)})</Text></Pressable>}
            {["Demo", "Concrete Pour", "Plant Delivery", "Sod Install", "Completion"].filter((n) => !d.milestones.some((m) => m.name === n)).map((n) => (
              <Pressable key={n} onPress={() => update((x) => { x.milestones.push({ key: key(), name: n, amount: 0, isDeposit: false }); })} style={[s.chip, { marginTop: 8 }]}>
                <Text style={s.chipText}>+ {n}</Text>
              </Pressable>
            ))}
            <Pressable onPress={autoSchedule} style={[s.chip, s.chipOn, { marginTop: 8 }]}><Text style={[s.chipText, s.chipTextOn]}>Split the rest evenly</Text></Pressable>
          </View>
        )}
      </View>

      <Text style={s.h2}>Contract details</Text>
      <View style={s.card}>
        <View style={s.row}>
          <View style={{ flex: 1 }}>
            <Text style={s.statLabel}>Approximate start date</Text>
            <TextInput editable={!locked} style={s.input} value={d.approxStart ?? ""} placeholder="YYYY-MM-DD" placeholderTextColor={theme.textMuted}
              onChangeText={(v) => update((x) => { x.approxStart = v.trim() || undefined; })} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.statLabel}>Approximate completion date</Text>
            <TextInput editable={!locked} style={s.input} value={d.approxCompletion ?? ""} placeholder="YYYY-MM-DD" placeholderTextColor={theme.textMuted}
              onChangeText={(v) => update((x) => { x.approxCompletion = v.trim() || undefined; })} />
          </View>
        </View>
        <View style={[s.rowWrap, { marginTop: 8 }]}>
          <Pressable disabled={locked} onPress={() => update((x) => { x.client65 = !x.client65; })} style={[s.chip, d.client65 && s.chipOn]}>
            <Text style={[s.chipText, d.client65 && s.chipTextOn]}>{d.client65 ? "Client is 65+: 5-day cancel ✓" : "Client is 65 or older?"}</Text>
          </Pressable>
          <Pressable disabled={locked} onPress={() => update((x) => { x.usesSubs = x.usesSubs === false; })} style={[s.chip, d.usesSubs !== false && s.chipOn]}>
            <Text style={[s.chipText, d.usesSubs !== false && s.chipTextOn]}>Subcontractors used: {d.usesSubs !== false ? "Yes" : "No"}</Text>
          </Pressable>
        </View>
        <Text style={[s.statLabel, { marginTop: 8 }]}>Documents that are part of the contract (one per line)</Text>
        <TextInput editable={!locked} multiline style={[s.input, { minHeight: 60 }]} value={d.incorporatedDocs ?? ""}
          placeholder={"Landscape design plan dated …\nHOA approval letter"} placeholderTextColor={theme.textMuted}
          onChangeText={(v) => update((x) => { x.incorporatedDocs = v; })} />
        {ready && (
          <View style={{ marginTop: 10 }}>
            {ready.map((r) => (
              <Text key={r.key} style={[s.body1, { marginTop: 3 }]}>
                <Text style={{ color: r.ok ? theme.good.fg : r.blocking ? theme.warn.fg : theme.notice.fg, fontWeight: "800" }}>{r.ok ? "✓" : r.blocking ? "✕" : "!"}</Text> {r.label}
              </Text>
            ))}
            <Text style={s.statLabel}>Checked when you save.</Text>
          </View>
        )}
        {d.quoteId && canSave && (
          <View style={[s.rowWrap, { marginTop: 10, gap: 8 }]}>
            <Pressable onPress={async () => { if (contract) { setContract(null); return; } const id = locked ? d.quoteId! : await save(); if (id) setContract(await loadContract(id)); }} style={[s.button, s.buttonGhost]}>
              <Text style={s.buttonGhostText}>{contract ? "Hide contract" : "Preview contract"}</Text>
            </Pressable>
            {!locked && (
              <Pressable disabled={busy} onPress={async () => {
                const id = await save(); if (!id) return;
                try { const url = await createSignLink("quote", id); setSignLink(url); setD({ ...(await loadQuote(project.id)) }); }
                catch (e: any) { setMsg({ text: e?.message ?? String(e), bad: true }); }
              }} style={[s.button, s.buttonGhost]}><Text style={s.buttonGhostText}>Send contract to client to sign</Text></Pressable>
            )}
          </View>
        )}
        {signLink && (
          <View style={{ marginTop: 8 }}>
            <Text style={s.body1} selectable>{signLink}</Text>
            <Pressable onPress={async () => { try { await (globalThis as any).navigator?.clipboard?.writeText(signLink); setMsg({ text: "Link copied: text or email it to the client", bad: false }); } catch { /* ignore */ } }}>
              <Text style={s.link}>Copy link</Text>
            </Pressable>
          </View>
        )}
      </View>
      {contract && <ContractView s={s} doc={contract} staff />}

      {msg && <Text style={[s.badge, msg.bad ? s.warn : s.good]}>{msg.text}</Text>}
      {!canSave && <Text style={[s.badge, s.notice]}>Sample preview: quotes can't be saved until you sign in.</Text>}
      {canSave && d.status !== "countersigned" && (
        confirmSold ? (
          <View style={[s.card, { marginTop: 12, borderColor: theme.primary }]}>
            <Text style={s.cardTitle}>California contract checklist</Text>
            {[
              ["Every sold line has a sub assigned", allLines.filter((l) => !l.isOption || l.optionSelected).every((l) => !!l.subId)] as [string, boolean],
              ...(ready ?? []).filter((r) => r.blocking).map((r) => [r.label, r.ok] as [string, boolean]),
            ].map(([label, ok]) => (
              <Text key={label} style={[s.body1, { marginTop: 4 }]}>
                <Text style={{ color: ok ? theme.good.fg : theme.warn.fg, fontWeight: "800" }}>{ok ? "✓" : "✕"}</Text> {label}
              </Text>
            ))}
            {d.status !== "client_signed" && (() => {
              const on = !!d.checklist?.copy;
              return (
                <Pressable onPress={() => update((x) => { x.checklist = { ...(x.checklist ?? {}), copy: !on }; })} style={{ flexDirection: "row", gap: 10, alignItems: "center", paddingVertical: 6 }}>
                  <View style={[s.checkbox, on && s.checkboxOn]}>{on && <Text style={s.checkmark}>✓</Text>}</View>
                  <Text style={[s.body1, { flex: 1 }]}>Signed on paper: the client got a complete signed copy of this contract, with both Notice of Cancellation forms</Text>
                </Pressable>
              );
            })()}
            <View style={s.divider} />
            <Text style={s.body1}>{d.status === "client_signed" ? "The client signed online. Countersign now? This" : "Mark this quote sold? This records the client's signature and"} FiveSTAR/Capital's countersignature,
              marks the project sold, sends each sub their contract and gives the salesperson a job walk task.</Text>
            <View style={s.row}>
              {(() => {
                const ok = allLines.filter((l) => !l.isOption || l.optionSelected).every((l) => !!l.subId) && (!deposit || deposit.amount <= maxDeposit)
                  && scheduled === t.price && !!ready && ready.every((r) => r.ok || !r.blocking) && (d.status === "client_signed" || !!d.checklist?.copy);
                return (
                  <Pressable style={[s.button, (!ok || busy) && { opacity: 0.5 }]} disabled={busy || !ok} onPress={sell}>
                    <Text style={s.buttonText}>{busy ? "Working…" : ok ? (d.status === "client_signed" ? "Countersign" : "Yes, mark sold") : "Finish the checklist first"}</Text>
                  </Pressable>
                );
              })()}
              <Pressable style={[s.button, s.buttonGhost]} onPress={() => setConfirmSold(false)}><Text style={s.buttonGhostText}>Not yet</Text></Pressable>
            </View>
          </View>
        ) : (
          <View style={s.row}>
            {!locked && <Pressable style={[s.button, busy && { opacity: 0.6 }]} disabled={busy} onPress={save}><Text style={s.buttonText}>{busy ? "Saving…" : "Save draft"}</Text></Pressable>}
            {d.quoteId && d.status === "draft" && (
              <Pressable style={[s.button, s.buttonGhost]} disabled={busy} onPress={async () => {
                const id = await save(); if (!id) return;
                try { await markQuoteSent(id); setD({ ...(await loadQuote(project.id)) }); setMsg({ text: "Marked sent: follow-up reminders set for day 2, 5 and 10", bad: false }); }
                catch (e: any) { setMsg({ text: e?.message ?? String(e), bad: true }); }
              }}><Text style={s.buttonGhostText}>Sent to client</Text></Pressable>
            )}
            <Pressable style={[s.button, d.status === "client_signed" ? undefined : s.buttonGhost]} disabled={busy} onPress={async () => { if (!locked) { const id = await save(); if (!id) return; } else refreshReady(d.quoteId); setConfirmSold(true); }}>
              <Text style={d.status === "client_signed" ? s.buttonText : s.buttonGhostText}>{d.status === "client_signed" ? "Countersign" : "Signed: mark sold"}</Text></Pressable>
          </View>
        )
      )}
    </View>
  );
}

function LineRow({ s, l, subs, milestones, locked, onChange, onRemove }: {
  s: S; l: QLine; subs: SubOption[]; milestones: QMilestone[]; locked: boolean;
  onChange: (fn: (l: QLine) => void) => void; onRemove: () => void;
}) {
  const theme = useTheme();
  const total = Math.round(l.quantity * l.unitPrice);
  const subName = subs.find((x) => x.id === l.subId)?.name;
  const msName = milestones.find((m) => m.key === l.milestoneKey)?.name;
  const [open, setOpen] = useState(!l.subId);
  return (
    <View style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: theme.border, marginTop: 8 }}>
      <View style={[s.titleRow, { alignItems: "flex-start" }]}>
        <View style={{ flex: 1 }}>
          <Text style={[s.body1, l.isOption && !l.optionSelected && { opacity: 0.55 }]}>
            {l.isOption ? (l.optionSelected ? "Option (chosen) · " : "Option · ") : ""}{l.passThrough ? "Pass-through · " : ""}{l.description}
          </Text>
          <Text style={s.muted}>{l.quantity} {l.unit} × {formatUSD(l.unitPrice)} · sub cost {formatUSD(Math.round(l.quantity * l.unitCost))}</Text>
          <Pressable disabled={locked} onPress={() => setOpen(!open)}>
            <Text style={[s.statLabel, !l.subId && { color: theme.warn.fg, fontWeight: "700" }]}>
              {subName ? `Sub: ${subName}` : "No sub assigned"} · Paid at: {msName ?? "last milestone"} {locked ? "" : open ? "▲" : "▼"}
            </Text>
          </Pressable>
        </View>
        <Text style={s.money}>{whole(total)}</Text>
      </View>
      {open && !locked && (
        <View>
          <View style={s.row}>
            <TextInput style={s.input} keyboardType="numeric" value={String(l.quantity)} placeholder="Qty"
              onChangeText={(v) => onChange((x) => { x.quantity = Number(v.replace(/[^0-9.]/g, "")) || 0; })} />
            <TextInput style={s.input} keyboardType="numeric" value={String(l.unitPrice / 100)} placeholder="Price/unit"
              onChangeText={(v) => onChange((x) => { x.unitPrice = Math.round((Number(v.replace(/[^0-9.]/g, "")) || 0) * 100); })} />
          </View>
          <Text style={s.statLabel}>Sub doing the work</Text>
          <View style={s.rowWrap}>
            {[...subs].sort((a, b) => Number(b.trades.includes(l.trade ?? "")) - Number(a.trades.includes(l.trade ?? ""))).map((o) => (
              <Pressable key={o.id} onPress={() => onChange((x) => { x.subId = o.id; })} style={[s.chip, { marginTop: 6 }, l.subId === o.id && s.chipOn]}>
                <Text style={[s.chipText, l.subId === o.id && s.chipTextOn]}>{o.name}</Text>
              </Pressable>
            ))}
          </View>
          {milestones.filter((m) => !m.isDeposit).length > 0 && (
            <>
              <Text style={[s.statLabel, { marginTop: 8 }]}>Sub is paid at</Text>
              <View style={s.rowWrap}>
                {milestones.filter((m) => !m.isDeposit).map((m) => (
                  <Pressable key={m.key} onPress={() => onChange((x) => { x.milestoneKey = m.key; })} style={[s.chip, { marginTop: 6 }, l.milestoneKey === m.key && s.chipOn]}>
                    <Text style={[s.chipText, l.milestoneKey === m.key && s.chipTextOn]}>{m.name || "Unnamed"}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          )}
          <View style={s.row}>
            <Pressable onPress={() => onChange((x) => { x.isOption = !x.isOption; x.optionSelected = false; })} style={[s.chip, l.isOption && s.chipOn]}>
              <Text style={[s.chipText, l.isOption && s.chipTextOn]}>Optional add-on</Text>
            </Pressable>
            {l.isOption && (
              <Pressable onPress={() => onChange((x) => { x.optionSelected = !x.optionSelected; })} style={[s.chip, l.optionSelected && s.chipOn]}>
                <Text style={[s.chipText, l.optionSelected && s.chipTextOn]}>Client chose it</Text>
              </Pressable>
            )}
            <Pressable onPress={() => onChange((x) => { x.passThrough = !x.passThrough; if (x.passThrough) x.unitCost = x.unitPrice; })} style={[s.chip, l.passThrough && s.chipOn]}>
              <Text style={[s.chipText, l.passThrough && s.chipTextOn]}>Pass-through fee (no commission)</Text>
            </Pressable>
            <Pressable onPress={onRemove}><Text style={[s.link, { marginTop: 6 }]}>Remove</Text></Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

function AddLine({ s, priceBook, subs, project, onAdd }: { s: S; priceBook: PriceBookItem[]; subs: SubOption[]; project: ProjectView; onAdd: (l: QLine) => void }) {
  const theme = useTheme();
  const [find, setFind] = useState("");
  const [qty, setQty] = useState("");
  const [item, setItem] = useState<PriceBookItem | null>(null);
  const matches = find ? priceBook.filter((i) => i.name.toLowerCase().includes(find.toLowerCase())).slice(0, 8) : [];
  const add = () => {
    if (!item || !Number(qty)) return;
    const sub = subs.find((o) => o.trades.includes(item.trade)) ?? undefined;
    onAdd({ key: key(), itemId: item.id, description: item.name, quantity: Number(qty), unit: item.unit, unitCost: item.unitCost,
      unitPrice: item.unitPrice, trade: item.trade, isOption: false, optionSelected: false, passThrough: !!item.passThrough,
      subId: project.subs.find((x) => sub && x.id === sub.id)?.id ?? sub?.id });
    setItem(null); setFind(""); setQty("");
  };
  return (
    <View style={{ marginTop: 10 }}>
      {item ? (
        <View style={s.row}>
          <Text style={[s.body1, { flex: 2, alignSelf: "center" }]}>{item.name} ({formatUSD(item.unitPrice)}/{item.unit})</Text>
          <TextInput style={s.input} keyboardType="numeric" value={qty} onChangeText={setQty} placeholder={`Qty (${item.unit})`} placeholderTextColor={theme.textMuted} autoFocus />
          <Pressable style={[s.button, { marginTop: 0 }]} onPress={add}><Text style={s.buttonText}>Add</Text></Pressable>
          <Pressable onPress={() => setItem(null)}><Text style={[s.link, { marginTop: 12 }]}>✕</Text></Pressable>
        </View>
      ) : (
        <>
          <TextInput style={[s.input, { flex: 0 }]} value={find} onChangeText={setFind} placeholder="+ Add a line: search the price book" placeholderTextColor={theme.textMuted} />
          <View style={s.rowWrap}>
            {matches.map((i) => (
              <Pressable key={i.id} onPress={() => setItem(i)} style={[s.chip, { marginTop: 6 }]}>
                <Text style={s.chipText}>{i.name} · {formatUSD(i.unitPrice)}/{i.unit}</Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

function CustomExclusion({ s, onAdd }: { s: S; onAdd: (e: string) => void }) {
  const theme = useTheme();
  const [v, setV] = useState("");
  return (
    <View style={s.row}>
      <TextInput style={s.input} value={v} onChangeText={setV} placeholder="Add another exclusion" placeholderTextColor={theme.textMuted} />
      <Pressable style={[s.button, s.buttonGhost, { marginTop: 0 }]} onPress={() => { if (v.trim()) { onAdd(v.trim()); setV(""); } }}>
        <Text style={s.buttonGhostText}>Add</Text>
      </Pressable>
    </View>
  );
}
