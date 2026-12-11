// Management pages: price book, subcontractors, team.
import { ContractSettings } from "./ContractSettings";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, Text, TextInput, View } from "react-native";
import { formatUSD } from "@fsc/core";
import type { S } from "./styles";
import { useTheme } from "./theme";
import { supabase } from "./supabase";
import { COMPANIES, type CompanySlug } from "./sampleData";
import {
  DEFAULT_TIERS, loadPriceItems, loadSubsFull, loadTeam, saveMember, savePriceItem, saveSub,
  type PriceItem, type Role, type SubFull, type TeamMember, loadDeleteRoles, setDeleteRole, loadCompanyOptions, setCompanyOption, setCompanyTerms, type CompanyOptions,
} from "./adminData";
import { JobberImport } from "./Import";

const TRADES = ["demo", "grading", "drainage", "concrete", "pavers", "patio-covers", "irrigation", "lighting", "planting", "sod", "other"];
const money = (c: number) => String(c / 100);
const cents = (v: string) => Math.round((Number(v.replace(/[^0-9.]/g, "")) || 0) * 100);
const today = () => new Date().toISOString().slice(0, 10);
const in30 = () => { const d = new Date(); d.setDate(d.getDate() + 30); return d.toISOString().slice(0, 10); };

function useLoad<T>(fn: () => Promise<T>, enabled: boolean) {
  const [data, setData] = useState<T | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const reload = useCallback(async () => { try { setData(await fn()); } catch (e: any) { setProblem(e.message); } }, [fn]);
  useEffect(() => { if (enabled) reload(); }, [enabled, reload]);
  return { data, problem, setProblem, reload };
}

function Field({ s, label, value, onChange, placeholder, numeric, flex }: { s: S; label: string; value: string; onChange: (v: string) => void; placeholder?: string; numeric?: boolean; flex?: number }) {
  const theme = useTheme();
  return (
    <View style={{ flex: flex ?? 1, minWidth: 120 }}>
      <Text style={[s.statLabel, { marginTop: 8 }]}>{label}</Text>
      <TextInput style={[s.input, { flex: 0, marginTop: 4 }]} value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={theme.textMuted}
        keyboardType={numeric ? "numeric" : "default"} />
    </View>
  );
}

const Chip = ({ s, label, on, onPress }: { s: S; label: string; on: boolean; onPress: () => void }) => (
  <Pressable onPress={onPress} style={[s.chip, { marginTop: 6 }, on && s.chipOn]}><Text style={[s.chipText, on && s.chipTextOn]}>{label}</Text></Pressable>
);

const NotSignedIn = ({ s }: { s: S }) => <Text style={[s.badge, s.notice]}>Sample preview: sign in as an admin to manage this.</Text>;

// ------------------------------------------------------------------ price book

export function PriceBookPage({ s, canEdit, isAdmin }: { s: S; canEdit: boolean; isAdmin: boolean }) {
  const theme = useTheme();
  const { data, problem, setProblem, reload } = useLoad(loadPriceItems, canEdit);
  const [find, setFind] = useState("");
  const [edit, setEdit] = useState<PriceItem | null>(null);
  const [showInactive, setShowInactive] = useState(false);
  if (!canEdit) return <NotSignedIn s={s} />;
  if (!data) return <ActivityIndicator color={theme.primary} />;
  const shown = data.filter((i) => (showInactive || i.active) && `${i.name} ${i.trade ?? ""}`.toLowerCase().includes(find.toLowerCase()));

  const save = async () => {
    if (!edit) return;
    if (!edit.name.trim() || !edit.unit.trim()) return setProblem("Name and unit are required.");
    try { await savePriceItem(edit); setEdit(null); await reload(); } catch (e: any) { setProblem(e.message); }
  };

  return (
    <View style={{ maxWidth: 1100 }}>
      <View style={s.titleRow}>
        <Text style={s.title}>Price book</Text>
        {isAdmin && <Pressable style={[s.button, { marginTop: 0 }]} onPress={() => setEdit({ name: "", unit: "sqft", unitCost: 0, unitPrice: 0, active: true })}><Text style={s.buttonText}>+ New item</Text></Pressable>}
      </View>
      <Text style={s.muted}>Cost is what the sub is paid. Price is what the client pays. Production rate drafts the schedule.</Text>
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
      {edit && (
        <View style={[s.card, { marginTop: 12, borderColor: theme.primary }]}>
          <Text style={s.cardTitle}>{edit.id ? "Edit item" : "New item"}</Text>
          <View style={[s.row, { flexWrap: "wrap" }]}>
            <Field s={s} label="Name" value={edit.name} onChange={(v) => setEdit({ ...edit, name: v })} flex={2} />
            <Field s={s} label="Unit" value={edit.unit} onChange={(v) => setEdit({ ...edit, unit: v })} placeholder="sqft, lnft, unit…" />
            <Field s={s} label="Sub cost per unit ($)" value={money(edit.unitCost)} onChange={(v) => setEdit({ ...edit, unitCost: cents(v) })} numeric />
            <Field s={s} label="Client price per unit ($)" value={money(edit.unitPrice)} onChange={(v) => setEdit({ ...edit, unitPrice: cents(v) })} numeric />
            <Field s={s} label="Units per crew-day" value={edit.productionPerDay ? String(edit.productionPerDay) : ""} onChange={(v) => setEdit({ ...edit, productionPerDay: Number(v) || undefined })} numeric />
          </View>
          <Field s={s} label="Description (shows on quotes)" value={edit.description ?? ""} onChange={(v) => setEdit({ ...edit, description: v })} />
          <Text style={[s.statLabel, { marginTop: 8 }]}>Trade (picks the sub and the schedule order)</Text>
          <View style={s.rowWrap}>{TRADES.map((t) => <Chip key={t} s={s} label={t} on={edit.trade === t} onPress={() => setEdit({ ...edit, trade: t })} />)}</View>
          <View style={[s.rowWrap, { marginTop: 8 }]}>
            <Chip s={s} label="Pass-through fee (permit, HOA)" on={!!edit.passThrough} onPress={() => setEdit({ ...edit, passThrough: !edit.passThrough, unitCost: !edit.passThrough ? edit.unitPrice : edit.unitCost })} />
          </View>
          {edit.passThrough ? <Text style={[s.statLabel, { marginTop: 8 }]}>Billed at cost: counts in job cost, no commission is paid on it.</Text>
            : edit.unitPrice > 0 && <Text style={[s.statLabel, { marginTop: 8 }]}>Cost is {((edit.unitCost / edit.unitPrice) * 100).toFixed(1)}% of price</Text>}
          <View style={s.row}>
            <Pressable style={s.button} onPress={save}><Text style={s.buttonText}>Save</Text></Pressable>
            {edit.id && <Pressable style={[s.button, s.buttonGhost]} onPress={() => setEdit({ ...edit, active: !edit.active })}><Text style={s.buttonGhostText}>{edit.active ? "Retire item" : "Bring back"}</Text></Pressable>}
            <Pressable style={[s.button, s.buttonGhost]} onPress={() => setEdit(null)}><Text style={s.buttonGhostText}>Cancel</Text></Pressable>
          </View>
        </View>
      )}
      <View style={[s.row, { alignItems: "center", marginTop: 12 }]}>
        <TextInput style={s.search} value={find} onChangeText={setFind} placeholder="Search items" placeholderTextColor={theme.textMuted} />
        <Chip s={s} label="Show retired" on={showInactive} onPress={() => setShowInactive(!showInactive)} />
      </View>
      <View style={[s.table, { marginTop: 12 }]}>
        <View style={[s.tr, s.thRow]}>
          {[["Item", 2.4], ["Trade", 1], ["Unit", 0.7], ["Cost", 0.9], ["Price", 0.9], ["Cost %", 0.8], ["Per day", 0.8]].map(([l, f]) =>
            <Text key={l as string} style={[s.th, { flex: f as number }]}>{l}</Text>)}
        </View>
        {shown.map((i) => (
          <Pressable key={i.id} disabled={!isAdmin} onPress={() => setEdit(i)} style={({ hovered }: any) => [s.tr, hovered && s.trHover, !i.active && { opacity: 0.5 }]}>
            <Text style={[s.tdStrong, { flex: 2.4 }]} numberOfLines={1}>{i.name}{i.passThrough ? "  · pass-through" : ""}</Text>
            <Text style={[s.td, { flex: 1 }]}>{i.trade ?? "–"}</Text>
            <Text style={[s.td, { flex: 0.7 }]}>{i.unit}</Text>
            <Text style={[s.td, { flex: 0.9 }]}>{formatUSD(i.unitCost)}</Text>
            <Text style={[s.td, { flex: 0.9 }]}>{formatUSD(i.unitPrice)}</Text>
            <Text style={[s.td, { flex: 0.8 }, i.unitPrice > 0 && i.unitCost / i.unitPrice > 0.6 && { color: theme.warn.fg, fontWeight: "700" }]}>
              {i.unitPrice > 0 ? `${((i.unitCost / i.unitPrice) * 100).toFixed(0)}%` : "–"}
            </Text>
            <Text style={[s.td, { flex: 0.8 }]}>{i.productionPerDay ?? "–"}</Text>
          </Pressable>
        ))}
      </View>
      {!isAdmin && <Text style={[s.muted, { marginTop: 8 }]}>Only admins can change the price book.</Text>}
    </View>
  );
}

// ------------------------------------------------------------------ subcontractors

export function SubsPage({ s, canEdit, isAdmin }: { s: S; canEdit: boolean; isAdmin: boolean }) {
  const theme = useTheme();
  const { data, problem, setProblem, reload } = useLoad(loadSubsFull, canEdit);
  const [edit, setEdit] = useState<SubFull | null>(null);
  if (!canEdit) return <NotSignedIn s={s} />;
  if (!data) return <ActivityIndicator color={theme.primary} />;
  const status = (x: SubFull) => {
    const dates = [x.licenseExpires, x.glExpires, x.wcExpires].filter(Boolean) as string[];
    const first0 = dates.sort()[0];
    if (first0 && first0 < today()) return { label: `Expired ${first0}: payments on hold`, style: s.warn };
    if (!x.wcExpires) return { label: "No workers' comp: payments on hold", style: s.warn };
    if (dates.length < 3 || !x.w9 || !x.cityLicense) return { label: "Missing documents", style: s.notice };
    const first = dates.sort()[0]!;
    if (first < today()) return { label: `Expired ${first}`, style: s.warn };
    if (first < in30()) return { label: `Expires ${first}`, style: s.notice };
    return { label: "Compliant", style: s.good };
  };
  const save = async () => {
    if (!edit) return;
    if (!edit.companyName.trim()) return setProblem("Company name is required.");
    try { await saveSub(edit); setEdit(null); await reload(); } catch (e: any) { setProblem(e.message); }
  };
  const d = (v?: string) => v ?? "";
  return (
    <View style={{ maxWidth: 1100 }}>
      <View style={s.titleRow}>
        <Text style={s.title}>Subcontractors</Text>
        {isAdmin && <Pressable style={[s.button, { marginTop: 0 }]} onPress={() => setEdit({ companyName: "", trades: [], w9: false, additionalInsured: false, active: true, cityLicense: false })}><Text style={s.buttonText}>+ New sub</Text></Pressable>}
      </View>
      <Text style={s.muted}>Keep license and insurance dates current. Workers' comp is required: a sub with no certificate date, or any expired license or insurance, can't be paid.</Text>
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
      {edit && (
        <View style={[s.card, { marginTop: 12, borderColor: theme.primary }]}>
          <Text style={s.cardTitle}>{edit.id ? edit.companyName : "New subcontractor"}</Text>
          <View style={[s.row, { flexWrap: "wrap" }]}>
            <Field s={s} label="Company" value={edit.companyName} onChange={(v) => setEdit({ ...edit, companyName: v })} flex={2} />
            <Field s={s} label="CSLB license #" value={d(edit.cslbLicense)} onChange={(v) => setEdit({ ...edit, cslbLicense: v })} />
            <Field s={s} label="Contact" value={d(edit.contactName)} onChange={(v) => setEdit({ ...edit, contactName: v })} />
            <Field s={s} label="Phone" value={d(edit.phone)} onChange={(v) => setEdit({ ...edit, phone: v })} />
            <Field s={s} label="Email" value={d(edit.email)} onChange={(v) => setEdit({ ...edit, email: v })} flex={2} />
          </View>
          <View style={[s.row, { flexWrap: "wrap" }]}>
            <Field s={s} label="License expires (YYYY-MM-DD)" value={d(edit.licenseExpires)} onChange={(v) => setEdit({ ...edit, licenseExpires: v })} />
            <Field s={s} label="General liability expires" value={d(edit.glExpires)} onChange={(v) => setEdit({ ...edit, glExpires: v })} />
            <Field s={s} label="Workers' comp expires (required)" value={d(edit.wcExpires)} onChange={(v) => setEdit({ ...edit, wcExpires: v })} />
            <Field s={s} label="City business license expires" value={d(edit.cityLicenseExpires)} onChange={(v) => setEdit({ ...edit, cityLicenseExpires: v })} />
          </View>
          <Text style={[s.statLabel, { marginTop: 8 }]}>Trades</Text>
          <View style={s.rowWrap}>{TRADES.map((t) => <Chip key={t} s={s} label={t} on={edit.trades.includes(t)}
            onPress={() => setEdit({ ...edit, trades: edit.trades.includes(t) ? edit.trades.filter((x) => x !== t) : [...edit.trades, t] })} />)}</View>
          <View style={s.rowWrap}>
            <Chip s={s} label={edit.w9 ? "W-9 on file ✓" : "No W-9 yet"} on={edit.w9} onPress={() => setEdit({ ...edit, w9: !edit.w9 })} />
            <Chip s={s} label={edit.additionalInsured ? "Additional insured endorsement ✓" : "No additional insured endorsement"} on={edit.additionalInsured} onPress={() => setEdit({ ...edit, additionalInsured: !edit.additionalInsured })} />
            <Chip s={s} label={edit.cityLicense ? "City business license on file ✓" : "No city business license"} on={edit.cityLicense} onPress={() => setEdit({ ...edit, cityLicense: !edit.cityLicense })} />
            <Chip s={s} label={edit.active ? "Active" : "Inactive"} on={edit.active} onPress={() => setEdit({ ...edit, active: !edit.active })} />
          </View>
          <View style={s.row}>
            <Pressable style={s.button} onPress={save}><Text style={s.buttonText}>Save</Text></Pressable>
            <Pressable style={[s.button, s.buttonGhost]} onPress={() => setEdit(null)}><Text style={s.buttonGhostText}>Cancel</Text></Pressable>
          </View>
        </View>
      )}
      <SubPapers s={s} />
      <View style={[s.gridTwo, { marginTop: 12 }]}>
        {data.map((x) => {
          const st = status(x);
          return (
            <Pressable key={x.id} disabled={!isAdmin} onPress={() => setEdit(x)} style={[s.card, s.gridItem, !x.active && { opacity: 0.5 }]}>
              <View style={s.titleRow}>
                <Text style={s.cardTitle}>{x.companyName}</Text>
                <Text style={[s.badge, { marginTop: 0 }, st.style]}>{st.label}</Text>
              </View>
              <Text style={s.muted}>{x.trades.join(", ") || "No trades set"}{x.cslbLicense ? ` · Lic ${x.cslbLicense}` : ""}</Text>
              <Text style={s.muted}>{[x.contactName, x.phone, x.email].filter(Boolean).join(" · ") || "No contact details"}</Text>
              {x.score && x.score.jobs > 0 && (
                <Text style={[s.statLabel, { marginTop: 6 }]}>
                  {x.score.jobs} job{x.score.jobs === 1 ? "" : "s"} · {x.score.late} late · {x.score.punch} punch item{x.score.punch === 1 ? "" : "s"} · {x.score.callbacks} warranty callback{x.score.callbacks === 1 ? "" : "s"} · {x.score.backcharges} back-charge{x.score.backcharges === 1 ? "" : "s"}{x.score.backchargeTotal ? ` (${formatUSD(x.score.backchargeTotal)})` : ""}
                </Text>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// ------------------------------------------------------------------ team

const ROLES: [Role, string][] = [["admin", "Admin"], ["owner_overview", "Owner overview"], ["office_support", "Office (sees costs)"],
  ["receptionist", "Receptionist"], ["salesperson", "Salesperson"], ["pm", "Project manager"], ["designer", "Designer"]];

const PAPER_KIND: Record<string, string> = {
  insurance_wc: "Workers' comp", insurance_gl: "Liability insurance", license: "CSLB license",
  city_license: "City license", w9: "W-9", other: "Other",
};

/** Papers subs uploaded from their portal: open, update the dates above, then tick "Checked". */
function SubPapers({ s }: { s: S }) {
  const theme = useTheme();
  const [rows, setRows] = useState<any[] | null>(null);
  const [all, setAll] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const load = useCallback(async () => {
    let q = supabase.from("sub_documents")
      .select("id, kind, file_name, storage_path, uploaded_at, reviewed_at, subcontractor:subcontractors(company_name)")
      .order("uploaded_at", { ascending: false }).limit(50);
    if (!all) q = q.is("reviewed_at", null);
    const { data, error } = await q;
    if (error) setProblem(error.message); else setRows(data ?? []);
  }, [all]);
  useEffect(() => { load(); }, [load]);
  const open = async (path: string) => {
    const { data, error } = await supabase.storage.from("sub-documents").createSignedUrl(path, 600);
    if (error || !data) return setProblem(error?.message ?? "Couldn't open the file.");
    if (typeof window !== "undefined") window.open(data.signedUrl, "_blank");
  };
  const checked = async (id: string) => {
    const { error } = await supabase.rpc("review_sub_document", { p_doc: id });
    if (error) setProblem(error.message); else await load();
  };
  if (!rows || (rows.length === 0 && !all)) return null;
  return (
    <View style={[s.card, { marginTop: 12, borderColor: theme.primary }]}>
      <View style={s.titleRow}>
        <Text style={s.cardTitle}>Papers from subs{!all ? ` · ${rows.length} to check` : ""}</Text>
        <Pressable onPress={() => setAll(!all)}><Text style={s.link}>{all ? "Only new" : "Show checked too"}</Text></Pressable>
      </View>
      <Text style={s.muted}>Sent from the sub portal. Open each one, update the dates on the sub, then tick it checked.</Text>
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
      {rows.map((r) => (
        <View key={r.id} style={[s.titleRow, { paddingVertical: 6, borderTopWidth: 1, borderTopColor: theme.border }]}>
          <View style={{ flex: 1 }}>
            <Text style={s.body1}>{r.subcontractor?.company_name ?? "Sub"} · {PAPER_KIND[r.kind] ?? r.kind}</Text>
            <Text style={s.tdMuted}>{r.file_name ?? ""} · {new Date(r.uploaded_at).toLocaleDateString()}</Text>
          </View>
          <Pressable onPress={() => open(r.storage_path)} style={[s.chip, { marginTop: 0 }]}><Text style={s.chipText}>Open</Text></Pressable>
          {r.reviewed_at ? <Text style={[s.badge, s.good, { marginTop: 0, marginLeft: 6 }]}>Checked</Text> : (
            <Pressable onPress={() => checked(r.id)} style={[s.chip, s.chipOn, { marginTop: 0, marginLeft: 6 }]}><Text style={[s.chipText, s.chipTextOn]}>Checked</Text></Pressable>
          )}
        </View>
      ))}
    </View>
  );
}

export function TeamPage({ s, canEdit, isAdmin, selfId, company }: { s: S; canEdit: boolean; isAdmin: boolean; selfId?: string; company?: CompanySlug }) {
  const theme = useTheme();
  const { data, problem, setProblem, reload } = useLoad(loadTeam, canEdit && isAdmin);
  const [edit, setEdit] = useState<(Omit<TeamMember, "id"> & { id?: string }) | null>(null);
  const [find, setFind] = useState("");
  const shown = useMemo(() => (data ?? []).filter((m) => m.name.toLowerCase().includes(find.toLowerCase())), [data, find]);
  if (!canEdit) return <NotSignedIn s={s} />;
  if (!isAdmin) return <Text style={[s.badge, s.notice]}>Only admins can manage the team.</Text>;
  if (!data) return <ActivityIndicator color={theme.primary} />;

  const toggleRole = (company: CompanySlug, role: Role) => edit && setEdit({ ...edit,
    roles: edit.roles.some((r) => r.company === company && r.role === role)
      ? edit.roles.filter((r) => !(r.company === company && r.role === role)) : [...edit.roles, { company, role }] });
  const save = async () => {
    if (!edit) return;
    if (!edit.name.trim()) return setProblem("Name is required.");
    if (!edit.id && !edit.email?.includes("@")) return setProblem("Add their email so they can create a login.");
    try { await saveMember(edit, selfId); setEdit(null); await reload(); } catch (e: any) { setProblem(e.message); }
  };
  const tierPct = (i: number, field: "rate" | "bonusRate") => edit ? String(Math.round((edit.coTiers[i]?.[field] ?? 0) * 1000) / 10) : "";
  const setTier = (i: number, field: "rate" | "bonusRate", v: string) => edit && setEdit({ ...edit,
    coTiers: edit.coTiers.map((t, j) => (j === i ? { ...t, [field]: (Number(v) || 0) / 100 } : t)) });

  return (
    <View style={{ maxWidth: 1100 }}>
      <View style={s.titleRow}>
        <Text style={s.title}>Team</Text>
        <Pressable style={[s.button, { marginTop: 0 }]} onPress={() => setEdit({ name: "", roles: [], companyEmails: {}, active: true, contractor: true, salesRate: 0.08, dockPct: 0, coTiers: DEFAULT_TIERS })}>
          <Text style={s.buttonText}>+ Add person</Text>
        </Pressable>
      </View>
      <Text style={s.muted}>Add someone with their email, then they create their own login with that email on the sign-in page.</Text>
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
      {edit && (
        <View style={[s.card, { marginTop: 12, borderColor: theme.primary }]}>
          <Text style={s.cardTitle}>{edit.id ? edit.name : "New person"}</Text>
          <View style={[s.row, { flexWrap: "wrap" }]}>
            <Field s={s} label="Full name" value={edit.name} onChange={(v) => setEdit({ ...edit, name: v })} />
            <Field s={s} label="Email (for their login)" value={edit.email ?? ""} onChange={(v) => setEdit({ ...edit, email: v })} flex={1.5} />
            <Field s={s} label="Phone" value={edit.phone ?? ""} onChange={(v) => setEdit({ ...edit, phone: v })} />
          </View>
          <View style={[s.row, { flexWrap: "wrap" }]}>
            <Field s={s} label="FiveSTAR email (replies on FiveSTAR jobs)" value={edit.companyEmails.fivestar ?? ""} onChange={(v) => setEdit({ ...edit, companyEmails: { ...edit.companyEmails, fivestar: v } })} />
            <Field s={s} label="Capital email (replies on Capital jobs)" value={edit.companyEmails.capital ?? ""} onChange={(v) => setEdit({ ...edit, companyEmails: { ...edit.companyEmails, capital: v } })} />
          </View>
          {edit.id === selfId ? (
            <Text style={[s.badge, s.notice]}>You can't change your own roles here (so you can't lock yourself out).</Text>
          ) : (
            (["fivestar", "capital"] as CompanySlug[]).map((c) => (
              <View key={c}>
                <Text style={[s.statLabel, { marginTop: 10 }]}>{COMPANIES[c].name}</Text>
                <View style={s.rowWrap}>{ROLES.map(([r, l]) => <Chip key={r} s={s} label={l} on={edit.roles.some((x) => x.company === c && x.role === r)} onPress={() => toggleRole(c, r)} />)}</View>
              </View>
            ))
          )}
          <View style={s.rowWrap}>
            <Chip s={s} label={edit.contractor ? "Independent contractor (1099)" : "Employee"} on={edit.contractor} onPress={() => setEdit({ ...edit, contractor: !edit.contractor })} />
            <Chip s={s} label={edit.active ? "Active" : "Inactive (can't sign in)"} on={edit.active} onPress={() => setEdit({ ...edit, active: !edit.active })} />
          </View>
          <Text style={[s.h2, { marginTop: 16 }]}>Commission</Text>
          <View style={[s.row, { flexWrap: "wrap" }]}>
            <Field s={s} label="Sales rate (%)" value={String(Math.round(edit.salesRate * 1000) / 10)} onChange={(v) => setEdit({ ...edit, salesRate: (Number(v) || 0) / 100 })} numeric />
            <Field s={s} label="Docked when job cost > 60% (% of payout)" value={String(Math.round(edit.dockPct * 1000) / 10)} onChange={(v) => setEdit({ ...edit, dockPct: (Number(v) || 0) / 100 })} numeric flex={1.5} />
          </View>
          <View style={[s.row, { flexWrap: "wrap" }]}>
            <Field s={s} label="CO under 52% cost: rate when paid (%)" value={tierPct(0, "rate")} onChange={(v) => setTier(0, "rate", v)} numeric />
            <Field s={s} label="…plus month-end bonus (%)" value={tierPct(0, "bonusRate")} onChange={(v) => setTier(0, "bonusRate", v)} numeric />
            <Field s={s} label="CO 52–62% cost: rate (%)" value={tierPct(1, "rate")} onChange={(v) => setTier(1, "rate", v)} numeric />
          </View>
          <View style={s.row}>
            <Pressable style={s.button} onPress={save}><Text style={s.buttonText}>Save</Text></Pressable>
            <Pressable style={[s.button, s.buttonGhost]} onPress={() => setEdit(null)}><Text style={s.buttonGhostText}>Cancel</Text></Pressable>
          </View>
        </View>
      )}
      <TextInput style={[s.search, { marginTop: 12 }]} value={find} onChangeText={setFind} placeholder="Search people" placeholderTextColor={theme.textMuted} />
      <View style={[s.table, { marginTop: 12 }]}>
        <View style={[s.tr, s.thRow]}>
          {[["Name", 1.6], ["Roles", 3], ["Email", 1.8], ["Sales %", 0.7]].map(([l, f]) => <Text key={l as string} style={[s.th, { flex: f as number }]}>{l}</Text>)}
        </View>
        {shown.map((m) => (
          <Pressable key={m.id} onPress={() => setEdit(m)} style={({ hovered }: any) => [s.tr, hovered && s.trHover, !m.active && { opacity: 0.5 }]}>
            <Text style={[s.tdStrong, { flex: 1.6 }]} numberOfLines={1}>{m.name}</Text>
            <Text style={[s.td, { flex: 3 }]} numberOfLines={2}>
              {(["fivestar", "capital"] as CompanySlug[]).map((c) => {
                const rs = m.roles.filter((r) => r.company === c).map((r) => ROLES.find(([k]) => k === r.role)?.[1] ?? r.role);
                return rs.length ? `${c === "fivestar" ? "FiveSTAR" : "Capital"}: ${rs.join(", ")}` : null;
              }).filter(Boolean).join(" · ") || "No roles"}
            </Text>
            <Text style={[s.td, { flex: 1.8 }]} numberOfLines={1}>{m.email ?? "No email yet"}</Text>
            <Text style={[s.td, { flex: 0.7 }]}>{m.roles.some((r) => r.role === "salesperson") ? `${(m.salesRate * 100).toFixed(1)}%` : "–"}</Text>
          </Pressable>
        ))}
      </View>
      {company && <CompanySettings s={s} company={company} />}
      {company && <ContractSettings s={s} company={company} isAdmin={isAdmin && canEdit} />}
      {company && <JobberImport s={s} company={company} />}
      <DeleteRights s={s} />
    </View>
  );
}

/** Who may delete records. Admins always can; signed quotes, change orders, contracts and signatures can never be deleted. */
function DeleteRights({ s }: { s: S }) {
  const [on, setOn] = useState<Role[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => { loadDeleteRoles().then(setOn).catch((e) => setProblem(e.message)); }, []);
  const flip = async (r: Role) => {
    if (!on) return;
    const next = !on.includes(r);
    try { await setDeleteRole(r, next); setOn(next ? [...on, r] : on.filter((x) => x !== r)); } catch (e: any) { setProblem(e.message); }
  };
  return (
    <View style={[s.card, { marginTop: 20 }]}>
      <Text style={s.cardTitle}>Who can delete</Text>
      <Text style={s.muted}>Admins (Tim and Shamarie) can always delete. Turn a role on to let it delete clients, leads, projects and draft documents too. Signed documents and signatures can never be deleted by anyone.</Text>
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
      <View style={[s.rowWrap, { marginTop: 8 }]}>
        {ROLES.filter(([r]) => r !== "admin").map(([r, label]) => <Chip key={r} s={s} label={label} on={!!on?.includes(r)} onPress={() => flip(r)} />)}
      </View>
    </View>
  );
}

/** Per-company settings that change pay or billing. */
function CompanySettings({ s, company }: { s: S; company: CompanySlug }) {
  const theme = useTheme();
  const [o, setO] = useState<({ id: string } & CompanyOptions) | null>(null);
  const [rate, setRate] = useState(""); const [min, setMin] = useState("");
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  const [terms, setTerms] = useState({ contract: "", design: "", warranty: "" });
  const load = () => loadCompanyOptions(company).then((x) => { setO(x); setRate(String(x.designHourlyRate / 100)); setMin(String(x.designMinHours));
    setTerms({ contract: x.contractTerms, design: x.designTerms, warranty: x.warrantyUrl }); }).catch((e) => setMsg({ text: e.message, bad: true }));
  useEffect(() => { setMsg(null); load(); }, [company]);
  if (!o) return null;
  const save = async (fn: () => Promise<void>) => { try { await fn(); await load(); setMsg({ text: "Saved" }); } catch (e: any) { setMsg({ text: e.message, bad: true }); } };
  return (
    <View style={[s.card, { marginTop: 20 }]}>
      <Text style={s.cardTitle}>Company settings</Text>
      <Text style={s.muted}>For the company you're viewing. Changes apply to payouts and bills created from now on.</Text>
      <View style={[s.rowWrap, { marginTop: 8 }]}>
        <Chip s={s} label={o.creditCosReduceCommission ? "Credit change orders reduce commission" : "Credit change orders don't reduce commission"}
          on={o.creditCosReduceCommission} onPress={() => save(() => setCompanyOption(o.id, "credit_cos_reduce_commission", !o.creditCosReduceCommission))} />
      </View>
      <View style={[s.row, { flexWrap: "wrap", alignItems: "center" }]}>
        <Text style={s.statLabel}>Design changes: $/hour</Text>
        <TextInput style={[s.input, { maxWidth: 110 }]} keyboardType="numeric" value={rate} onChangeText={setRate} placeholderTextColor={theme.textMuted} />
        <Text style={s.statLabel}>minimum hours</Text>
        <TextInput style={[s.input, { maxWidth: 90 }]} keyboardType="numeric" value={min} onChangeText={setMin} placeholderTextColor={theme.textMuted} />
        <Pressable style={[s.button, { marginTop: 0 }]} onPress={() => save(async () => {
          const r = Math.round(Number(rate) * 100), m = Number(min);
          if (!(r > 0) || !(m >= 0)) throw new Error("Enter a rate and minimum hours");
          await setCompanyOption(o.id, "design_hourly_rate", r); await setCompanyOption(o.id, "design_min_hours", m);
        })}><Text style={s.buttonText}>Save</Text></Pressable>
      </View>
      <Text style={[s.statLabel, { marginTop: 14 }]}>Warranty link (shown on the client portal and the completion sign-off)</Text>
      <TextInput style={[s.input, { flex: 0, marginTop: 2 }]} value={terms.warranty} onChangeText={(v) => setTerms({ ...terms, warranty: v })} placeholder="https://…" placeholderTextColor={theme.textMuted} autoCapitalize="none" />
      <Text style={[s.statLabel, { marginTop: 8 }]}>Contract wording on install quotes (shown to clients on their portal)</Text>
      <TextInput style={[s.input, { flex: 0, marginTop: 2, minHeight: 140 }]} multiline value={terms.contract} onChangeText={(v) => setTerms({ ...terms, contract: v })} placeholderTextColor={theme.textMuted} />
      <Text style={[s.statLabel, { marginTop: 8 }]}>Design contract wording</Text>
      <TextInput style={[s.input, { flex: 0, marginTop: 2, minHeight: 70 }]} multiline value={terms.design} onChangeText={(v) => setTerms({ ...terms, design: v })} placeholderTextColor={theme.textMuted} />
      <Pressable style={s.button} onPress={() => save(() => setCompanyTerms(o.id, terms.contract, terms.design, terms.warranty))}><Text style={s.buttonText}>Save wording</Text></Pressable>
      {msg && <Text style={[s.badge, msg.bad ? s.warn : s.good]}>{msg.text}</Text>}
    </View>
  );
}
