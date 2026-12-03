// The California home improvement contract, rendered from contract_document(quote): staff preview and the client's sign page.
// Order follows docs/contract-compliance.md (d). Price only: never cost. Payment notices bold and >= 12pt; body >= 10pt.
import { Fragment } from "react";
import { Linking, Platform, Pressable, Text, View } from "react-native";
import type { S } from "./styles";
import { useTheme } from "./theme";

type Notice = { key: string; title: string; body: string; verified?: boolean; version?: number };
export type ContractDoc = {
  status: string; company: { name: string; legal_name: string; address?: string; phone?: string; email?: string; cancel_email?: string; license?: string; classes?: string };
  buyer: { name: string; phone?: string; email?: string }; site?: string; salesperson: { name?: string; his?: string };
  signed_on?: string; cancel_days: number; cancel_by?: string; approx_start?: string; approx_completion?: string;
  contract_price: number; down_payment?: number; payments: { name: string; amount: number; deposit: boolean; description?: string }[];
  sections: { name: string; total: number; lines: { description: string; quantity: number; unit: string; total: number; option: boolean }[] }[];
  exclusions?: string[]; incorporated_docs?: string; uses_subcontractors: boolean; terms?: string; warranty_url?: string;
  notices: Notice[]; all_verified: boolean;
};

const usd = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const day = (d?: string) => (d ? new Date(d.length === 10 ? `${d}T12:00:00` : d).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "—");

export function ContractView({ s, doc, staff }: { s: S; doc: ContractDoc; staff?: boolean }) {
  const theme = useTheme();
  const n = (k: string) => doc.notices.find((x) => x.key === k);
  const H = ({ children }: { children: string }) => <Text style={{ fontSize: 15, fontWeight: "800", color: theme.text, marginTop: 18, marginBottom: 4 }}>{children}</Text>;
  const P = ({ children, bold }: { children: any; bold?: boolean }) => <Text style={{ fontSize: 14, lineHeight: 21, color: theme.text, fontWeight: bold ? "700" : "400" }}>{children}</Text>;
  const Box = ({ notice, strong }: { notice?: Notice; strong?: boolean }) => !notice ? null : (
    <View style={{ marginTop: 6 }}>
      {staff && !notice.verified && <Text style={[s.badge, s.warn, { alignSelf: "flex-start", marginTop: 0, marginBottom: 4 }]}>Wording not verified against the statute</Text>}
      {notice.body.split("\n\n").map((para, i) => (
        <Text key={i} style={{ fontSize: strong ? 16 : 14, lineHeight: strong ? 23 : 21, fontWeight: strong ? "800" : "400", color: theme.text, marginTop: i ? 8 : 0 }}>{para}</Text>
      ))}
    </View>
  );
  const docs = (doc.incorporated_docs ?? "").split("\n").map((x) => x.trim()).filter(Boolean);
  const company = doc.company;

  return (
    <View style={[s.card, { padding: 22 }]}>
      {staff && !doc.all_verified && (
        <Text style={[s.badge, s.warn, { marginTop: 0, marginBottom: 12 }]}>
          Some notice wording hasn't been checked word for word against the official statute yet (Team page → Contract wording). Have it checked before clients sign.
        </Text>
      )}
      {/* Page 1 */}
      <Text style={{ fontSize: 22, fontWeight: "800", color: theme.text, letterSpacing: -0.4 }}>{company.legal_name}</Text>
      <P>{[company.address, company.phone].filter(Boolean).join(" · ")}</P>
      <P>CSLB License #{company.license}{company.classes ? ` · ${company.classes}` : ""}</P>
      <View style={[s.divider, { marginVertical: 12 }]} />
      <Text style={{ fontSize: 18, fontWeight: "800", color: theme.text }}>Home Improvement Contract</Text>
      <P>Date buyer signed: <Text style={{ fontWeight: "700" }}>{doc.signed_on ? day(doc.signed_on) : "not signed yet"}</Text></P>
      <P>A Notice of Cancellation may be sent to {company.legal_name}, {company.address ?? "[address]"}, or by email to {company.cancel_email ?? "[email]"}.</P>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 18, marginTop: 10 }}>
        <View style={{ minWidth: 220, flex: 1 }}><H>Buyer</H><P>{doc.buyer.name}</P>{doc.buyer.phone ? <P>{doc.buyer.phone}</P> : null}{doc.buyer.email ? <P>{doc.buyer.email}</P> : null}</View>
        <View style={{ minWidth: 220, flex: 1 }}><H>Job site</H><P>{doc.site || "—"}</P></View>
        <View style={{ minWidth: 220, flex: 1 }}><H>Salesperson</H><P>{doc.salesperson.name ?? "—"}</P><P>HIS registration: {doc.salesperson.his ?? "—"}</P></View>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 18 }}>
        <View style={{ minWidth: 220, flex: 1 }}><H>Approximate Start Date</H><P>{day(doc.approx_start)}</P></View>
        <View style={{ minWidth: 220, flex: 1 }}><H>Approximate Completion Date</H><P>{day(doc.approx_completion)}</P></View>
        <View style={{ minWidth: 220, flex: 1 }}><H>Contract Price</H><Text style={{ fontSize: 20, fontWeight: "800", color: theme.text }}>{usd(doc.contract_price)}</Text></View>
      </View>

      <H>Down Payment</H>
      <P>{doc.down_payment ? usd(doc.down_payment) : "None"}</P>
      <Box notice={n("down_payment_notice")} strong />

      <H>Schedule of Progress Payments</H>
      {doc.payments.filter((p) => !p.deposit).map((p, i) => (
        <View key={i} style={[s.titleRow, { marginTop: 6, alignItems: "flex-start" }]}>
          <View style={{ flex: 1 }}><P bold>{i + 1}. {p.name}</P>{p.description ? <P>{p.description}</P> : null}</View>
          <P bold>{usd(p.amount)}</P>
        </View>
      ))}
      <Box notice={n("progress_payment_notice")} strong />

      <H>Description of the Project and Description of the Significant Materials to be Used and Equipment to be Installed</H>
      {doc.sections.map((sec) => (
        <View key={sec.name} style={{ marginTop: 8 }}>
          <View style={s.titleRow}><P bold>{sec.name}</P><P bold>{usd(sec.total)}</P></View>
          {sec.lines.map((l, i) => <P key={i}>• {l.description} ({Number(l.quantity).toLocaleString("en-US")} {l.unit}){l.option ? " (option chosen)" : ""}</P>)}
        </View>
      ))}
      {doc.exclusions && doc.exclusions.length > 0 && (
        <View style={{ marginTop: 8 }}><P bold>Not included (can be added by change order)</P>{doc.exclusions.map((e, i) => <P key={i}>• {e}</P>)}</View>
      )}

      <H>List of Documents to be Incorporated into the Contract</H>
      {docs.length ? docs.map((d, i) => <P key={i}>• {d}</P>) : <P>None besides this contract and its signed change orders.</P>}
      {doc.warranty_url ? <Pressable onPress={() => Linking.openURL(doc.warranty_url!)}><Text style={[s.link, { marginTop: 4 }]}>Warranty terms</Text></Pressable> : null}

      <H>Note About Extra Work and Change Orders</H>
      <Box notice={n("change_order_note")} />

      <H>Use of Subcontractors</H>
      <P>Will a subcontractor be used on this project?  {doc.uses_subcontractors ? "☒ Yes   ☐ No" : "☐ Yes   ☒ No"}</P>
      <Box notice={n("subcontractor_disclaimer")} />

      <H>Insurance</H>
      <Box notice={n("insurance_cgl")} />
      <Box notice={n("insurance_wc")} />

      {doc.terms ? (<><H>Client Responsibilities and Company Terms</H>{doc.terms.split("\n").filter((x) => x.trim()).map((t, i) => <P key={i}>{t}</P>)}</>) : null}

      <H>Mechanics Lien Warning</H>
      <Box notice={n("mechanics_lien_warning")} />

      <H>Information about the Contractors State License Board (CSLB)</H>
      <Box notice={n("cslb_notice")} />

      <H>{n("right_to_cancel")?.title ?? "Right to Cancel"}</H>
      <Box notice={n("right_to_cancel")} />

      {[1, 2].map((copy) => (
        <View key={copy} style={{ marginTop: 18, borderWidth: 1, borderStyle: "dashed", borderColor: theme.border, borderRadius: 12, padding: 14 }}>
          <Text style={{ fontSize: 15, fontWeight: "800", color: theme.text }}>NOTICE OF CANCELLATION{copy === 2 ? " (copy)" : ""}</Text>
          <Box notice={n("notice_of_cancellation")} />
        </View>
      ))}
      {Platform.OS === "web" && (
        <Pressable onPress={() => (globalThis as any).print?.()} style={{ marginTop: 14 }}><Text style={s.link}>Print or save as PDF</Text></Pressable>
      )}
    </View>
  );
}

// Change order notices (CO note, SB 517 disclaimer) and payment/schedule effect, for the sign page.
export function ChangeOrderNotices({ s, doc }: { s: S; doc: Record<string, any> }) {
  const theme = useTheme();
  const notices: { title: string; body: string }[] = (doc.notices ?? []).filter(Boolean);
  if (!notices.length && !doc.payment_effect && !doc.schedule_effect) return null;
  return (
    <View style={{ marginTop: 12 }}>
      {doc.payment_effect ? <Fragment><Text style={s.cardTitle}>Effect on the payment schedule</Text><Text style={{ color: theme.text, fontSize: 14 }}>{doc.payment_effect}</Text></Fragment> : null}
      {doc.schedule_effect ? <Fragment><Text style={[s.cardTitle, { marginTop: 8 }]}>Effect on the completion date</Text><Text style={{ color: theme.text, fontSize: 14 }}>{doc.schedule_effect}</Text></Fragment> : null}
      {notices.map((x) => (
        <View key={x.title} style={{ marginTop: 10 }}>
          <Text style={s.cardTitle}>{x.title}</Text>
          <Text style={{ color: theme.text, fontSize: 14, lineHeight: 21 }}>{x.body}</Text>
        </View>
      ))}
    </View>
  );
}
