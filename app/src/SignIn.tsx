import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { supabase } from "./supabase";

type Mode = "signIn" | "signUp" | "reset";

const friendly = (msg: string) =>
  /database error saving new user/i.test(msg)
    ? "This email isn't on the FiveSTAR / Capital team list yet. Ask the office to add you."
    : /invalid login credentials/i.test(msg)
      ? "Email or password is incorrect."
      : /email not confirmed/i.test(msg)
        ? "Please confirm your email first. Check your inbox for the link."
        : msg;

export function SignIn({ onPreview }: { onPreview: () => void }) {
  const [mode, setMode] = useState<Mode>("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  const submit = async () => {
    setBusy(true);
    setMessage(null);
    try {
      if (mode === "signIn") {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      } else if (mode === "signUp") {
        if (password.length < 8) throw new Error("Use at least 8 characters for your password.");
        const { error } = await supabase.auth.signUp({ email: email.trim(), password });
        if (error) throw error;
        setMessage({ text: "Check your email for a confirmation link, then sign in here.", error: false });
        setMode("signIn");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
        if (error) throw error;
        setMessage({ text: "If that email is on the team, a reset link is on its way.", error: false });
      }
    } catch (e: any) {
      setMessage({ text: friendly(e?.message ?? String(e)), error: true });
    } finally {
      setBusy(false);
    }
  };

  const title = mode === "signIn" ? "Sign in" : mode === "signUp" ? "Create your login" : "Reset password";

  return (
    <View style={styles.wrap}>
      <View style={styles.card}>
        <Text style={styles.brand}>FiveStarCapital</Text>
        <Text style={styles.sub}>FiveSTAR Landscape · Capital Landscape</Text>
        <Text style={styles.title}>{title}</Text>
        <TextInput style={styles.input} placeholder="Work email" autoCapitalize="none" autoComplete="email"
          keyboardType="email-address" value={email} onChangeText={setEmail} />
        {mode !== "reset" && (
          <TextInput style={styles.input} placeholder="Password" secureTextEntry value={password}
            onChangeText={setPassword} onSubmitEditing={submit} />
        )}
        {message && <Text style={[styles.msg, message.error ? styles.err : styles.ok]}>{message.text}</Text>}
        <Pressable style={styles.button} onPress={submit} disabled={busy}>
          {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>{title}</Text>}
        </Pressable>
        <View style={styles.links}>
          {mode !== "signIn" && <Pressable onPress={() => setMode("signIn")}><Text style={styles.link}>Back to sign in</Text></Pressable>}
          {mode === "signIn" && <Pressable onPress={() => setMode("signUp")}><Text style={styles.link}>First time? Create your login</Text></Pressable>}
          {mode === "signIn" && <Pressable onPress={() => setMode("reset")}><Text style={styles.link}>Forgot password</Text></Pressable>}
        </View>
        <Pressable onPress={onPreview}><Text style={[styles.link, styles.preview]}>Look around with sample data</Text></Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: "center", padding: 16, backgroundColor: "#2f3b33" },
  card: { backgroundColor: "#fff", borderRadius: 14, padding: 24, maxWidth: 420, width: "100%", alignSelf: "center" },
  brand: { fontSize: 24, fontWeight: "700", color: "#225238" },
  sub: { color: "#5b645e", marginBottom: 20 },
  title: { fontSize: 18, fontWeight: "700", color: "#1d241f", marginBottom: 12 },
  input: { borderWidth: 1, borderColor: "#cfd5ce", borderRadius: 8, padding: 12, marginBottom: 10, fontSize: 16 },
  button: { backgroundColor: "#225238", borderRadius: 8, padding: 14, alignItems: "center", marginTop: 4 },
  buttonText: { color: "#fff", fontWeight: "700", fontSize: 16 },
  msg: { padding: 10, borderRadius: 8, marginBottom: 8 },
  err: { backgroundColor: "#fdecea", color: "#a1261b" },
  ok: { backgroundColor: "#e3f3e6", color: "#1f6b33" },
  links: { flexDirection: "row", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginTop: 14 },
  link: { color: "#225238", fontWeight: "600" },
  preview: { marginTop: 18, textAlign: "center", color: "#5b645e" },
});
