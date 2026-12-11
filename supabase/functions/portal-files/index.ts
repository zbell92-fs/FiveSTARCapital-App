// Edge Function "portal-files": files for the public portal pages (no login).
// - POST JSON {action: "photos", token}: client portal token -> signed URLs (1 hour) for the photos the PM chose to show.
// - POST multipart (token, kind, file): sub portal token -> stores a compliance paper in the private bucket
//   "sub-documents" at <sub_id>/<time>-<name> and records it (office gets a task to check it).
// Every check is done in the database (portal_shared_photos, sub_portal_whoami, sub_portal_record_upload), which only the
// service role can call. Deployed with verify_jwt = false because the pages use the publishable key, not a login.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KINDS = ["insurance_gl", "insurance_wc", "license", "city_license", "w9", "other"];
const TYPES: Record<string, string> = {
  "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/heic": "heic", "image/heif": "heif", "image/webp": "webp",
};
const MAX = 15 * 1024 * 1024;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  try {
    const ct = req.headers.get("content-type") ?? "";
    if (ct.includes("multipart/form-data")) {
      const form = await req.formData();
      const token = String(form.get("token") ?? "");
      const kind = String(form.get("kind") ?? "other");
      const file = form.get("file");
      if (!UUID.test(token)) return json({ error: "This link is not active." }, 403);
      if (!KINDS.includes(kind)) return json({ error: "Pick what the paper is." }, 400);
      if (!(file instanceof File)) return json({ error: "Choose a file first." }, 400);
      if (file.size > MAX) return json({ error: "That file is over 15 MB. Try a photo or a smaller PDF." }, 400);
      const ext = TYPES[file.type];
      if (!ext) return json({ error: "Send a PDF or a photo (JPG, PNG, HEIC)." }, 400);
      const { data: sub, error: e1 } = await db.rpc("sub_portal_whoami", { p_token: token });
      if (e1 || !sub) return json({ error: "This link is not active. Please call the office." }, 403);
      const name = (file.name || `paper.${ext}`).replace(/[^\w.\- ]+/g, "_").slice(-80);
      const path = `${sub}/${Date.now()}-${kind}.${ext}`;
      const up = await db.storage.from("sub-documents").upload(path, file, { contentType: file.type, upsert: false });
      if (up.error) return json({ error: up.error.message }, 400);
      const { error: e2 } = await db.rpc("sub_portal_record_upload", { p_token: token, p_kind: kind, p_path: path, p_name: name });
      if (e2) {
        await db.storage.from("sub-documents").remove([path]);
        return json({ error: e2.message }, 400);
      }
      return json({ ok: true });
    }

    const body = await req.json().catch(() => ({}));
    if (body?.action === "photos") {
      if (!UUID.test(String(body.token ?? ""))) return json({ error: "This link is not active." }, 403);
      const { data: rows, error } = await db.rpc("portal_shared_photos", { p_token: body.token });
      if (error) return json({ error: error.message }, 400);
      const list = (rows ?? []) as { storage_path: string; caption: string | null; phase: string | null; taken_at: string }[];
      if (!list.length) return json({ photos: [] });
      const { data: urls, error: e3 } = await db.storage.from("project-files").createSignedUrls(list.map((r) => r.storage_path), 60 * 60);
      if (e3) return json({ error: e3.message }, 400);
      const byPath = Object.fromEntries((urls ?? []).filter((u) => u.signedUrl).map((u) => [u.path, u.signedUrl]));
      return json({ photos: list.filter((r) => byPath[r.storage_path]).map((r) => ({ url: byPath[r.storage_path], caption: r.caption, phase: r.phase, taken_at: r.taken_at })) });
    }
    return json({ error: "Unknown request" }, 400);
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 400);
  }
});
