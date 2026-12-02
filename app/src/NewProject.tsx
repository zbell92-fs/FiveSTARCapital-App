// Create a project: pick or add the client, the address, what area, and who sells / manages it.
import { useEffect, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import type { S } from "./styles";
import { useTheme } from "./theme";
import { COMPANIES, type CompanySlug } from "./sampleData";
import { createProject, loadClients, loadCompanyStaff, type ClientOption, type StaffOption } from "./data";

const AREAS = ["Backyard", "Front Yard", "Front & Backyard", "Side Yard", "Full Property"];

export function NewProject({ s, company, myId, onCancel, onCreated }:
  { s: S; company: CompanySlug; myId?: string; onCancel: () => void; onCreated: (id: string) => void }) {
  const theme = useTheme();
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [staff, setStaff] = useState<StaffOption[]>([]);
  const [find, setFind] = useState("");
  const [client, setClient] = useState<ClientOption | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [nc, setNc] = useState({ name: "", email: "", phone: "" });
  const [propertyId, setPropertyId] = useState<string | undefined>();
  const [np, setNp] = useState({ street: "", city: "", postalCode: "" });
  const [name, setName] = useState("Backyard");
  const [salespersonId, setSalespersonId] = useState<string | undefined>();
  const [pmId, setPmId] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    loadClients().then(setClients).catch((e) => setProblem(e.message));
    loadCompanyStaff(company).then((list) => {
      setStaff(list);
      if (myId && list.some((x) => x.id === myId && x.role === "salesperson")) setSalespersonId(myId);
    }).catch((e) => setProblem(e.message));
  }, [company, myId]);

  const matches = find.trim()
    ? clients.filter((c) => `${c.name} ${c.email ?? ""} ${c.phone ?? ""} ${c.properties.map((p) => p.street).join(" ")}`.toLowerCase().includes(find.toLowerCase())).slice(0, 8)
    : [];
  const salespeople = staff.filter((x) => x.role === "salesperson");
  const pms = staff.filter((x) => x.role === "pm");

  const save = async () => {
    setProblem(null);
    if (!client && !isNew) return setProblem("Pick the client, or choose New client.");
    if (isNew && !nc.name.trim()) return setProblem("Enter the new client's name.");
    if (!propertyId && !np.street.trim()) return setProblem("Pick the address or enter a new one.");
    if (!name.trim()) return setProblem("Name the area of work, like Backyard.");
    if (!salespersonId) return setProblem("Choose the salesperson.");
    setSaving(true);
    try {
      const id = await createProject({
        company, clientId: client?.id, newClient: isNew ? nc : undefined,
        propertyId, newProperty: propertyId ? undefined : np, name, salespersonId, pmId,
      });
      onCreated(id);
    } catch (e: any) {
      setProblem(e?.message ?? String(e));
    } finally {
      setSaving(false);
    }
  };

  const field = (value: string, onChange: (v: string) => void, placeholder: string, extra?: object) => (
    <TextInput style={[s.input, { flex: 0, marginTop: 8 }, extra]} value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={theme.textMuted} />
  );
  const chip = (label: string, on: boolean, onPress: () => void, key?: string) => (
    <Pressable key={key ?? label} onPress={onPress} style={[s.chip, { marginTop: 6 }, on && s.chipOn]}>
      <Text style={[s.chipText, on && s.chipTextOn]}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={{ maxWidth: 760 }}>
      <Pressable onPress={onCancel}><Text style={s.crumb}>‹ Projects</Text></Pressable>
      <Text style={[s.title, { marginTop: 6 }]}>New project</Text>
      <Text style={s.muted}>{COMPANIES[company].name}</Text>

      <Text style={s.h2}>Client</Text>
      {client ? (
        <View style={[s.card, s.titleRow]}>
          <View style={{ flex: 1 }}>
            <Text style={s.cardTitle}>{client.name}</Text>
            <Text style={s.muted}>{[client.email, client.phone].filter(Boolean).join(" · ") || "No contact details"}</Text>
          </View>
          <Pressable onPress={() => { setClient(null); setPropertyId(undefined); }}><Text style={s.link}>Change</Text></Pressable>
        </View>
      ) : isNew ? (
        <View style={s.card}>
          {field(nc.name, (v) => setNc({ ...nc, name: v }), "Client name (e.g. Ann & William Vandenberg)", { marginTop: 0 })}
          {field(nc.email, (v) => setNc({ ...nc, email: v }), "Email")}
          {field(nc.phone, (v) => setNc({ ...nc, phone: v }), "Phone")}
          <Pressable onPress={() => setIsNew(false)}><Text style={[s.link, { marginTop: 10, marginBottom: 0 }]}>Search existing clients instead</Text></Pressable>
        </View>
      ) : (
        <>
          {field(find, setFind, "Search clients by name, email, phone or address", { marginTop: 0 })}
          {matches.map((c) => (
            <Pressable key={c.id} onPress={() => { setClient(c); setFind(""); setPropertyId(c.properties[0]?.id); }} style={[s.card, { marginTop: 8, marginBottom: 0 }]}>
              <Text style={s.body1}>{c.name}</Text>
              <Text style={s.muted}>{c.properties.map((p) => p.street).join(" · ") || c.email || ""}</Text>
            </Pressable>
          ))}
          {find.trim() !== "" && matches.length === 0 && <Text style={[s.muted, { marginTop: 8 }]}>No client matches "{find}".</Text>}
          <Pressable onPress={() => { setIsNew(true); setNc({ ...nc, name: find }); }} style={[s.button, s.buttonGhost]}>
            <Text style={s.buttonGhostText}>+ New client</Text>
          </Pressable>
        </>
      )}

      <Text style={s.h2}>Address</Text>
      {client && client.properties.length > 0 && (
        <View style={s.rowWrap}>
          {client.properties.map((p) => chip(`${p.street}${p.city ? `, ${p.city}` : ""}`, propertyId === p.id, () => setPropertyId(p.id), p.id))}
          {chip("+ Another address", !propertyId, () => setPropertyId(undefined))}
        </View>
      )}
      {!propertyId && (
        <View>
          {field(np.street, (v) => setNp({ ...np, street: v }), "Street address")}
          <View style={s.row}>
            <TextInput style={s.input} value={np.city} onChangeText={(v) => setNp({ ...np, city: v })} placeholder="City" placeholderTextColor={theme.textMuted} />
            <TextInput style={s.input} value={np.postalCode} onChangeText={(v) => setNp({ ...np, postalCode: v })} placeholder="ZIP" placeholderTextColor={theme.textMuted} />
          </View>
        </View>
      )}

      <Text style={s.h2}>Area of work</Text>
      <View style={s.rowWrap}>{AREAS.map((a) => chip(a, name === a, () => setName(a)))}</View>
      {field(name, setName, "Or type a name")}

      <Text style={s.h2}>Salesperson</Text>
      <View style={s.rowWrap}>
        {salespeople.length === 0 && <Text style={s.muted}>No salespeople found for this company.</Text>}
        {salespeople.map((x) => chip(x.name, salespersonId === x.id, () => setSalespersonId(x.id), x.id))}
      </View>

      <Text style={s.h2}>Project manager (can be assigned later)</Text>
      <View style={s.rowWrap}>
        {chip("Not yet", !pmId, () => setPmId(undefined))}
        {pms.map((x) => chip(x.name, pmId === x.id, () => setPmId(x.id), x.id))}
      </View>

      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
      <View style={s.row}>
        <Pressable style={[s.button, saving && { opacity: 0.6 }]} disabled={saving} onPress={save}>
          <Text style={s.buttonText}>{saving ? "Creating…" : "Create project"}</Text>
        </Pressable>
        <Pressable style={[s.button, s.buttonGhost]} onPress={onCancel}><Text style={s.buttonGhostText}>Cancel</Text></Pressable>
      </View>
    </View>
  );
}
