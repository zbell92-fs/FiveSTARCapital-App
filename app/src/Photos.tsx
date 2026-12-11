// Photos tab (everyone on the job) and receipts (staff): take or pick images and attach them to the project.
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Image, Pressable, Text, TextInput, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { formatUSD } from "@fsc/core";
import type { S } from "./styles";
import { useTheme } from "./theme";
import { addPhoto, addReceipt, loadPhotos, loadReceipts, setPhotoShared, type Photo, type Receipt } from "./filesData";

const PHASES = ["Before", "During", "After", "Issue", "Inspection", "Delivery"];
const fmt = (d: string) => new Date(d).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

async function pick(camera: boolean): Promise<{ uri: string; mime?: string }[]> {
  if (camera) {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error("Camera permission is needed to take photos.");
    const r = await ImagePicker.launchCameraAsync({ quality: 0.7 });
    return r.canceled ? [] : r.assets.map((a) => ({ uri: a.uri, mime: a.mimeType ?? undefined }));
  }
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: true, quality: 0.7 });
  return r.canceled ? [] : r.assets.map((a) => ({ uri: a.uri, mime: a.mimeType ?? undefined }));
}

export function PhotosTab({ s, projectId, canEdit, isStaff }: { s: S; projectId: string; canEdit: boolean; isStaff: boolean }) {
  const theme = useTheme();
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [phase, setPhase] = useState("During");
  const [caption, setCaption] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [big, setBig] = useState<Photo | null>(null);
  const [rAmount, setRAmount] = useState("");
  const [rVendor, setRVendor] = useState("");

  const reload = useCallback(async () => {
    if (!canEdit) { setPhotos([]); return; }
    try {
      setPhotos(await loadPhotos(projectId));
      if (isStaff) setReceipts(await loadReceipts(projectId));
    } catch (e: any) { setProblem(e.message); }
  }, [projectId, canEdit, isStaff]);
  useEffect(() => { reload(); }, [reload]);

  const add = async (camera: boolean) => {
    setProblem(null);
    if (!canEdit) return setProblem("Sample preview: sign in to add photos.");
    try {
      const files = await pick(camera);
      if (!files.length) return;
      setBusy(true);
      for (const f of files) await addPhoto(projectId, f.uri, f.mime, phase, caption);
      setCaption("");
      await reload();
    } catch (e: any) { setProblem(e?.message ?? String(e)); }
    finally { setBusy(false); }
  };
  const addR = async (withPhoto: boolean) => {
    setProblem(null);
    const amount = Math.round((Number(rAmount.replace(/[^0-9.]/g, "")) || 0) * 100);
    if (!amount) return setProblem("Enter the receipt amount.");
    try {
      const files = withPhoto ? await pick(false) : [];
      setBusy(true);
      await addReceipt(projectId, amount, rVendor, files[0]?.uri, files[0]?.mime);
      setRAmount(""); setRVendor("");
      await reload();
    } catch (e: any) { setProblem(e?.message ?? String(e)); }
    finally { setBusy(false); }
  };

  if (!photos) return <ActivityIndicator color={theme.primary} />;
  return (
    <View>
      <View style={s.card}>
        <View style={s.rowWrap}>
          {PHASES.map((p) => (
            <Pressable key={p} onPress={() => setPhase(p)} style={[s.chip, { marginTop: 6 }, phase === p && s.chipOn]}><Text style={[s.chipText, phase === p && s.chipTextOn]}>{p}</Text></Pressable>
          ))}
        </View>
        <TextInput style={[s.input, { flex: 0, marginTop: 8 }]} value={caption} onChangeText={setCaption} placeholder="Caption (optional)" placeholderTextColor={theme.textMuted} />
        <View style={s.row}>
          <Pressable style={[s.button, busy && { opacity: 0.6 }]} disabled={busy} onPress={() => add(true)}><Text style={s.buttonText}>{busy ? "Uploading…" : "Take photo"}</Text></Pressable>
          <Pressable style={[s.button, s.buttonGhost]} disabled={busy} onPress={() => add(false)}><Text style={s.buttonGhostText}>Choose photos</Text></Pressable>
        </View>
      </View>
      {problem && <Text style={[s.badge, s.warn]}>{problem}</Text>}
      {!canEdit && <Text style={[s.badge, s.notice]}>Sample preview: sign in to see and add photos.</Text>}
      {big && (
        <Pressable onPress={() => setBig(null)} style={[s.card, { alignItems: "center" }]}>
          {big.url && <Image source={{ uri: big.url }} style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: 12 }} resizeMode="contain" />}
          <Text style={[s.muted, { marginTop: 8 }]}>{[big.phase, big.caption, big.by, fmt(big.takenAt)].filter(Boolean).join(" · ")} (tap to close)</Text>
        </Pressable>
      )}
      <View style={[s.rowWrap, { gap: 10 }]}>
        {photos.map((p) => (
          <Pressable key={p.id} onPress={() => setBig(p)} style={{ width: 150 }}>
            {p.url ? <Image source={{ uri: p.url }} style={{ width: 150, height: 112, borderRadius: 12, backgroundColor: theme.surfaceAlt }} /> : <View style={{ width: 150, height: 112, borderRadius: 12, backgroundColor: theme.surfaceAlt }} />}
            <Text style={s.statLabel} numberOfLines={1}>{p.phase ?? "Photo"} · {fmt(p.takenAt)}</Text>
            {isStaff && canEdit && (
              <Pressable onPress={async () => { try { await setPhotoShared(p.id, !p.clientVisible); await reload(); } catch (e: any) { setProblem(e.message); } }}>
                <Text style={[s.tdMuted, p.clientVisible && { color: theme.primary, fontWeight: "600" }]}>{p.clientVisible ? "✓ Client sees it" : "Show to client"}</Text>
              </Pressable>
            )}
          </Pressable>
        ))}
      </View>
      {photos.length === 0 && canEdit && <Text style={s.muted}>No photos yet.</Text>}

      {isStaff && canEdit && (
        <>
          <Text style={s.h2}>Receipts (company-bought materials, counted in job cost)</Text>
          <View style={s.card}>
            <View style={s.row}>
              <TextInput style={s.input} value={rAmount} onChangeText={setRAmount} keyboardType="numeric" placeholder="Amount ($)" placeholderTextColor={theme.textMuted} />
              <TextInput style={[s.input, { flex: 2 }]} value={rVendor} onChangeText={setRVendor} placeholder="Vendor (e.g. SiteOne)" placeholderTextColor={theme.textMuted} />
            </View>
            <View style={s.row}>
              <Pressable style={s.button} disabled={busy} onPress={() => addR(true)}><Text style={s.buttonText}>Add with photo</Text></Pressable>
              <Pressable style={[s.button, s.buttonGhost]} disabled={busy} onPress={() => addR(false)}><Text style={s.buttonGhostText}>Add without photo</Text></Pressable>
            </View>
          </View>
          {receipts.map((r) => (
            <View key={r.id} style={[s.card, s.titleRow, { paddingVertical: 12 }]}>
              <View style={{ flex: 1 }}>
                <Text style={s.body1}>{r.vendor ?? "Receipt"} · {fmt(r.createdAt)}</Text>
                {r.url && <Pressable onPress={() => (globalThis as any).open?.(r.url, "_blank")}><Text style={s.link}>View receipt</Text></Pressable>}
              </View>
              <Text style={s.money}>{formatUSD(r.amount)}</Text>
            </View>
          ))}
        </>
      )}
    </View>
  );
}
