// Photos and receipts in private storage (bucket "project-files", path <project>/<kind>/<file>).
import { effectiveUid, supabase } from "./supabase";

type Row = Record<string, any>;
const must = <T,>(r: { data: T; error: any }): T => { if (r.error) throw new Error(r.error.message); return r.data; };
const BUCKET = "project-files";

export interface Photo { id: string; url?: string; path: string; phase?: string; caption?: string; takenAt: string; by?: string; clientVisible?: boolean }
export interface Receipt { id: string; vendor?: string; amount: number; url?: string; createdAt: string }

async function signed(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 60 * 60);
  return Object.fromEntries((data ?? []).filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl]));
}

async function upload(projectId: string, kind: "photos" | "receipts", uri: string, mime?: string): Promise<string> {
  const blob = await (await fetch(uri)).blob();
  const ext = (mime ?? blob.type ?? "image/jpeg").split("/")[1]?.replace("jpeg", "jpg") ?? "jpg";
  const path = `${projectId}/${kind}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  must(await supabase.storage.from(BUCKET).upload(path, blob, { contentType: mime ?? blob.type ?? "image/jpeg" }));
  return path;
}

export async function loadPhotos(projectId: string): Promise<Photo[]> {
  const rows = must(await supabase.from("project_photos").select("id, storage_path, phase, caption, taken_at, client_visible, by:profiles(full_name)")
    .eq("project_id", projectId).order("taken_at", { ascending: false })) as Row[];
  const urls = await signed(rows.map((r) => r.storage_path));
  return rows.map((r) => ({ id: r.id, path: r.storage_path, url: urls[r.storage_path], phase: r.phase ?? undefined, caption: r.caption ?? undefined,
    takenAt: r.taken_at, by: r.by?.full_name, clientVisible: !!r.client_visible }));
}

export async function addPhoto(projectId: string, uri: string, mime: string | undefined, phase?: string, caption?: string) {
  const path = await upload(projectId, "photos", uri, mime);
  must(await supabase.from("project_photos").insert({ project_id: projectId, storage_path: path, phase: phase || null, caption: caption?.trim() || null, uploaded_by: await effectiveUid() }));
}

/** Show (or hide) a photo on the client portal. */
export async function setPhotoShared(id: string, shared: boolean) {
  const { error } = await supabase.rpc("set_photo_shared", { p_photo: id, p_shared: shared });
  if (error) throw new Error(error.message);
}

export async function loadReceipts(projectId: string): Promise<Receipt[]> {
  const rows = must(await supabase.from("receipts").select("*").eq("project_id", projectId).order("created_at", { ascending: false })) as Row[];
  const urls = await signed(rows.filter((r) => r.storage_path).map((r) => r.storage_path));
  return rows.map((r) => ({ id: r.id, vendor: r.vendor ?? undefined, amount: Number(r.amount), url: r.storage_path ? urls[r.storage_path] : undefined, createdAt: r.created_at }));
}

export async function addReceipt(projectId: string, amount: number, vendor: string, uri?: string, mime?: string) {
  const path = uri ? await upload(projectId, "receipts", uri, mime) : null;
  must(await supabase.from("receipts").insert({ project_id: projectId, amount, vendor: vendor.trim() || null, storage_path: path, uploaded_by: await effectiveUid() }));
}
