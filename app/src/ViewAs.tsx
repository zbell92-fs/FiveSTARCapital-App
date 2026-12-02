// Admin "View as": pick a team member and use the app exactly as they would.
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import type { S } from "./styles";
import { useTheme } from "./theme";
import type { Person } from "./data";

export function ViewAsBanner({ s, name, onStop }: { s: S; name: string; onStop: () => void }) {
  const theme = useTheme();
  return (
    <View style={{ backgroundColor: theme.warn.bg, paddingVertical: 8, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 12, flexWrap: "wrap", justifyContent: "center" }}>
      <Text style={{ color: theme.warn.fg, fontWeight: "700" }}>Viewing as {name}.</Text>
      <Text style={{ color: theme.warn.fg }}>You see what they see. Anything you do is real and recorded as them.</Text>
      <Pressable onPress={onStop} style={{ backgroundColor: theme.warn.fg, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999 }}>
        <Text style={{ color: theme.warn.bg, fontWeight: "800" }}>Stop viewing</Text>
      </Pressable>
    </View>
  );
}

export function ViewAsPicker({ s, people, onPick, onClose }: { s: S; people: Person[]; onPick: (p: Person) => void; onClose: () => void }) {
  const theme = useTheme();
  const [find, setFind] = useState("");
  const shown = people.filter((p) => p.name.toLowerCase().includes(find.toLowerCase())).slice(0, 30);
  return (
    <View style={[s.card, { borderColor: theme.primary, maxWidth: 520 }]}>
      <View style={s.titleRow}>
        <Text style={s.cardTitle}>View the app as…</Text>
        <Pressable onPress={onClose}><Text style={s.link}>Close</Text></Pressable>
      </View>
      <Text style={s.muted}>Pick anyone to see exactly what they see and can do. Stop any time from the red banner.</Text>
      <TextInput style={[s.input, { flex: 0, marginTop: 10 }]} value={find} onChangeText={setFind} placeholder="Search the team" placeholderTextColor={theme.textMuted} autoFocus />
      <View style={[s.rowWrap, { marginTop: 6 }]}>
        {shown.map((p) => (
          <Pressable key={p.id} onPress={() => onPick(p)} style={[s.chip, { marginTop: 6 }]}><Text style={s.chipText}>{p.name}</Text></Pressable>
        ))}
      </View>
    </View>
  );
}
