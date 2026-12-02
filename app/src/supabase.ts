import "react-native-url-polyfill/auto";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./config";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    // Phones keep the login in device storage; the web uses the browser's storage.
    storage: Platform.OS === "web" ? undefined : AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === "web",
  },
});

/** The person the app is acting as: yourself, or whoever an admin is viewing as. */
export async function effectiveUid(): Promise<string> {
  const { data, error } = await supabase.rpc("effective_uid");
  if (error || !data) throw new Error(error?.message ?? "Not signed in");
  return data as string;
}
