// Client portal. Public page /portal/<token> (no login, PRICE only), and the staff box that shares the link.
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { formatUSD } from "@fsc/core";
import { supabase } from "./supabase";
import { makeTheme, ThemeContext, useTheme } from "./theme";
import { makeStyles, type S } from "./styles";

type Row = Record<string, any>;
export const portalUrl = (token: string) => `https://fivestarcapital.vercel.app/portal/${token}`;
const signUrl = (token: string) => `https://fivestarcapital.vercel.app/sign/${token}`;
const day = (d?: string | null) => (d ? new Date(d.length === 10 ? `${d}T12:00:00` : d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "");
const METHOD: Record<string, string> = { check: "Check", ach: "Bank transfer", card: "Card", financing_wells_fargo: "Wells Fargo financing", financing_regions: "Regions financing", other: "Payment" };
const STAGE: Record<string, string> = {
  quoting: "Designing your project", sold: "Sold: getting you scheduled", job_walk: "Job walk", scheduled: "Scheduled",
  in_progress: "Work in progress", punch_list: "Final touches", complete: "Complete", warranty: "Complete (under warranty)", cancelled: "Cancelled",
};

async function rpc(fn: string, args: Row) {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data;
}

// ------------------------------------------------------------------ public page
export function PortalPage({ token }: { token: string }) {
  const [p, setP] = useState<Row | null>(null);
  const load = useCallback(() => rpc("get_client_portal", { p_token: token }).then(setP).catch((e) => setP({ error: e.message })), [token]);
  useEffect(() => { load(); }, [load]);
  const theme = useMemo(() => makeTheme(p?.company_slug === "capital" ? "capital" : "fivestar", false), [p?.company_slug]);
  const s = useMemo(() => makeStyles(theme), [theme]);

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

  return (
    <ThemeContext.Provider value={theme}>
      <ScrollView style={{ backgroundColor: theme.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 48, maxWidth: 760, width: "100%", alignSelf: "center" }}>
        <View style={s.brandBlock}>
          <Text style={s.brandName}>{p.company}</Text>
          <Text style={s.brandSub}>CSLB #{p.cslb_license}{p.company_phone ? ` · ${p.company_phone}` : ""}</Text>
        </View>
        <Text style={s.eyebrow}>Your project</Text>
        <Text style={s.title}>{p.client}</Text>
        <Text style={s.muted}>{p.project}{p.address ? ` · ${p.address}` : ""}</Text>
        <Text style={[s.badge, s.notice, { marginTop: 10 }]}>{STAGE[p.status] ?? p.status}</Text>

        {pending.length > 0 && (
          <View style={[s.card, { borderColor: theme.primary, marginTop: 12 }]}>
            <Text style={s.cardTitle}>Waiting on your signature</Text>
            {pending.map((c) => (
              <View key={c.number} style={[s.titleRow, { paddingVertical: 8 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={s.body1}>Change order {c.number}: {c.title}</Text>
                  <Text style={s.money}>{formatUSD(Number(c.total))}</Text>
                  {Number(c.total) > 1000000 && <Text style={s.muted}>Half at signing ({formatUSD(Math.round(Number(c.total) / 2))}), half when the work is done</Text>}
                </View>
                {c.sign_token
                  ? <Pressable style={[s.button, { marginTop: 0 }]} onPress={() => (globalThis as any).open?.(signUrl(c.sign_token), "_self")}><Text style={s.buttonText}>Review & sign</Text></Pressable>
                  : <Text style={s.muted}>Your PM will send the link</Text>}
              </View>
            ))}
          </View>
        )}

        <View style={[s.row, { gap: 12, flexWrap: "wrap" }]}>
          <View style={[s.hero, { flex: 1, minWidth: 220 }]}>
            <Text style={s.heroLabel}>Balance</Text>
            <Text style={s.heroValue}>{formatUSD(Number(p.balance))}</Text>
            <Text style={s.heroSub}>of {formatUSD(Number(p.contract) + Number(p.change_orders_total))} · paid {formatUSD(Number(p.paid))}</Text>
          </View>
          <View style={[s.card, { flex: 1, minWidth: 220, marginVertical: 0 }]}>
            <Text style={s.statLabel}>Next payment</Text>
            <Text style={s.cardTitle}>{nextDue ? nextDue.name : "All paid. Thank you!"}</Text>
            {nextDue && <Text style={s.money}>{formatUSD(Number(nextDue.amount))}</Text>}
            {nextDue && <Text style={s.muted}>{nextDue.status === "invoiced" ? "Due now" : "Due when this stage is done"}</Text>}
          </View>
        </View>

        {(p.pm || p.salesperson) && (
          <View style={s.card}>
            <Text style={s.cardTitle}>Your team</Text>
            {p.pm && <Text style={s.body1}>Project manager: {p.pm}{p.pm_phone ? ` · ${p.pm_phone}` : ""}</Text>}
            {p.salesperson && <Text style={s.body1}>Designer / sales: {p.salesperson}</Text>}
            {p.company_phone && <Text style={s.muted}>Office: {p.company_phone}</Text>}
          </View>
        )}

        {(p.schedule as Row[]).length > 0 && (
          <>
            <Text style={s.h2}>Schedule</Text>
            <View style={s.card}>
              {(p.schedule as Row[]).map((x, i) => (
                <View key={i} style={[s.titleRow, { paddingVertical: 6 }]}>
                  <Text style={[s.body1, { flex: 1 }]}>{x.done ? "✓ " : ""}{x.name}</Text>
                  <Text style={s.muted}>{day(x.start_date)}{x.end_date !== x.start_date ? ` – ${day(x.end_date)}` : ""}</Text>
                </View>
              ))}
              <Text style={[s.statLabel, { marginTop: 6 }]}>Dates can move with weather and inspections. Your PM will keep you posted.</Text>
            </View>
          </>
        )}

        <Text style={s.h2}>Payments</Text>
        <View style={s.card}>
          {(p.milestones as Row[]).map((m, i) => (
            <View key={i} style={[s.titleRow, { paddingVertical: 6 }]}>
              <Text style={[s.body1, { flex: 1 }]}>{m.name}</Text>
              <Text style={[s.statLabel, { marginRight: 12 }]}>{m.status === "paid" ? "Paid ✓" : m.status === "invoiced" ? "Due" : "Upcoming"}</Text>
              <Text style={s.money}>{formatUSD(Number(m.amount))}</Text>
            </View>
          ))}
          {(p.payments as Row[]).length > 0 && <View style={s.divider} />}
          {(p.payments as Row[]).map((x, i) => (
            <View key={i} style={[s.titleRow, { paddingVertical: 4 }]}>
              <Text style={[s.muted, { flex: 1 }]}>Received {day(x.received_at)} · {METHOD[x.method] ?? "Payment"}</Text>
              <Text style={s.muted}>{formatUSD(Number(x.amount))}</Text>
            </View>
          ))}
        </View>

        {sections.length > 0 && (
          <>
            <Text style={s.h2}>Your contract</Text>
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
              <View style={s.titleRow}><Text style={s.cardTitle}>Contract</Text><Text style={s.money}>{formatUSD(Number(p.contract))}</Text></View>
            </View>
          </>
        )}

        {signedCOs.length > 0 && (
          <>
            <Text style={s.h2}>Signed change orders</Text>
            <View style={s.card}>
              {signedCOs.map((c) => (
                <View key={c.number} style={[s.titleRow, { paddingVertical: 4 }]}>
                  <Text style={[s.body1, { flex: 1 }]}>#{c.number} {c.title} <Text style={s.muted}>· signed {day(c.signed_at)}</Text></Text>
                  <Text style={s.money}>{formatUSD(Number(c.total))}</Text>
                  {Number(c.total) > 1000000 && <Text style={s.muted}>Half at signing ({formatUSD(Math.round(Number(c.total) / 2))}), half when the work is done</Text>}
                </View>
              ))}
            </View>
          </>
        )}

        {(p.punch as Row[]).length > 0 && (
          <>
            <Text style={s.h2}>Punch list</Text>
            <View style={s.card}>
              {(p.punch as Row[]).map((x, i) => (
                <Text key={i} style={[s.body1, { paddingVertical: 3 }]}>{x.done ? "✓" : "○"} {x.description}{x.by_client ? <Text style={s.muted}> (you added)</Text> : null}</Text>
              ))}
            </View>
          </>
        )}

        {p.warranty && (
          <View style={s.card}>
            <Text style={s.cardTitle}>Warranty</Text>
            <Text style={s.body1}>Plants and softscape: through {day(p.warranty.softscape_until)}</Text>
            <Text style={s.body1}>Hardscape, irrigation and lighting: through {day(p.warranty.hardscape_until)}</Text>
            {p.warranty_url && <Pressable onPress={() => Linking.openURL(p.warranty_url)}><Text style={[s.link, { marginTop: 8 }]}>Read the full warranty</Text></Pressable>}
          </View>
        )}
        {!p.warranty && p.warranty_url && (
          <Pressable onPress={() => Linking.openURL(p.warranty_url)}><Text style={[s.link, { marginTop: 8 }]}>Our warranty</Text></Pressable>
        )}
        {p.contract_terms && <ContractTerms s={s} text={p.contract_terms} />}

        <AskBox s={s} token={token} status={p.status} hasWarranty={!!p.warranty} onSent={load} />

        {(p.requests as Row[]).length > 0 && (
          <View style={{ marginTop: 8 }}>
            <Text style={s.statLabel}>What you've sent us</Text>
            {(p.requests as Row[]).map((r, i) => (
              <Text key={i} style={[s.muted, { marginTop: 4 }]}>{day(r.created_at)} · {r.kind === "punch" ? "Punch item" : r.kind === "warranty" ? "Warranty" : "Message"}: {r.body}</Text>
            ))}
          </View>
        )}
      </ScrollView>
    </ThemeContext.Provider>
  );
}

function AskBox({ s, token, status, hasWarranty, onSent }: { s: S; token: string; status: string; hasWarranty: boolean; onSent: () => void }) {
  const theme = useTheme();
  const kinds: [string, string][] = [["message", "Message my PM"]];
  if (["in_progress", "punch_list", "complete", "warranty"].includes(status)) kinds.push(["punch", "Add to punch list"]);
  if (hasWarranty) kinds.push(["warranty", "Warranty service"]);
  const [kind, setKind] = useState("message");
  const [body, setBody] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const send = async () => {
    setNote(null); setBusy(true);
    try {
      await rpc("portal_request", { p_token: token, p_kind: kind, p_body: body, p_category: kind === "warranty" ? cat : null });
      setBody(""); setNote("Sent. We'll get back to you soon."); onSent();
    } catch (e: any) { setNote(e?.message ?? String(e)); }
    finally { setBusy(false); }
  };
  return (
    <View style={[s.card, { marginTop: 16 }]}>
      <Text style={s.cardTitle}>Questions or requests</Text>
      <View style={s.rowWrap}>
        {kinds.map(([k, label]) => (
          <Pressable key={k} onPress={() => setKind(k)} style={[s.chip, { marginTop: 6 }, kind === k && s.chipOn]}><Text style={[s.chipText, kind === k && s.chipTextOn]}>{label}</Text></Pressable>
        ))}
      </View>
      {kind === "warranty" && (
        <View style={s.rowWrap}>
          {[["softscape", "Plants / softscape"], ["hardscape", "Hardscape"], ["underground", "Irrigation / lighting"]].map(([k, label]) => (
            <Pressable key={k} onPress={() => setCat(k)} style={[s.chip, { marginTop: 6 }, cat === k && s.chipOn]}><Text style={[s.chipText, cat === k && s.chipTextOn]}>{label}</Text></Pressable>
          ))}
        </View>
      )}
      <TextInput style={[s.input, { flex: 0, marginTop: 8, minHeight: 80 }]} multiline value={body} onChangeText={setBody} maxLength={2000}
        placeholder={kind === "punch" ? "What needs a touch-up?" : kind === "warranty" ? "What's wrong, and where?" : "Your message"} placeholderTextColor={theme.textMuted} />
      <Pressable style={[s.button, (busy || !body.trim()) && { opacity: 0.5 }]} disabled={busy || !body.trim()} onPress={send}><Text style={s.buttonText}>{busy ? "Sending…" : "Send"}</Text></Pressable>
      {note && <Text style={[s.muted, { marginTop: 6 }]}>{note}</Text>}
    </View>
  );
}

// ------------------------------------------------------------------ staff: share the link
export function PortalShare({ s, projectId, canEdit }: { s: S; projectId: string; canEdit: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  useEffect(() => {
    if (!canEdit) return;
    supabase.from("portal_links").select("last_opened_at").eq("project_id", projectId).is("revoked_at", null)
      .order("created_at", { ascending: false }).limit(1).then(({ data }) => setOpened(data?.[0]?.last_opened_at ?? null));
  }, [projectId, canEdit]);
  if (!canEdit) return null;
  const get = async () => { setProblem(null); try { setUrl(portalUrl(await rpc("create_portal_link", { p_project: projectId }))); } catch (e: any) { setProblem(e.message); } };
  const off = async () => { setProblem(null); try { await rpc("revoke_portal_links", { p_project: projectId }); setUrl(null); setOpened(null); } catch (e: any) { setProblem(e.message); } };
  const copy = async () => { try { await (globalThis as any).navigator?.clipboard?.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ } };
  return (
    <View style={{ marginTop: 14 }}>
      <Text style={s.statLabel}>Client portal</Text>
      {opened && <Text style={s.muted}>Client last opened {day(opened)}</Text>}
      {url ? (
        <View>
          <Text style={[s.statLabel, { marginTop: 4 }]}>Send this private link to the client (no login):</Text>
          <Text selectable style={[s.prop, { fontSize: 12 }]}>{url}</Text>
          <View style={[s.row, { marginVertical: 4 }]}>
            <Pressable onPress={copy}><Text style={s.link}>{copied ? "Copied ✓" : "Copy"}</Text></Pressable>
            <Pressable onPress={() => (globalThis as any).open?.(url, "_blank")}><Text style={[s.link, { marginLeft: 16 }]}>Open</Text></Pressable>
            <Pressable onPress={off}><Text style={[s.link, { marginLeft: 16 }]}>Turn off</Text></Pressable>
          </View>
        </View>
      ) : (
        <Pressable onPress={get}><Text style={s.link}>Get client portal link</Text></Pressable>
      )}
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
    </View>
  );
}

function ContractTerms({ s, text }: { s: S; text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={s.card}>
      <Pressable onPress={() => setOpen(!open)}><Text style={s.cardTitle}>{open ? "▾" : "▸"} Contract terms</Text></Pressable>
      {open && <Text style={[s.body1, { marginTop: 6 }]}>{text}</Text>}
    </View>
  );
}
