import "server-only";
import { prisma } from "@/lib/prisma";
import { getPost, MarketingError } from "./store";

/**
 * Saves finished graphics to Google Drive: Generated Content / 2027 / 01 January. Drive is a copy for people to browse.
 * Bridge's database is still where posts live. Off until the four settings are there; see docs/marketing.md.
 *
 * It uses a person's own Google sign-in, because Google gives service accounts no storage. The permission it asks for
 * (drive.file) only reaches files Bridge made, so it can't see anything else in that Drive.
 */
const setting = () => { const { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret, GOOGLE_DRIVE_REFRESH_TOKEN: refresh, GOOGLE_DRIVE_FOLDER_ID: folder } = process.env; return id && secret && refresh && folder ? { id, secret, refresh, folder } : null; };
export const driveReady = () => !!setting();
// Only the sandbox can point this somewhere else.
const fake = process.env.SANDBOX === "1" ? process.env.SANDBOX_GOOGLE_URL : undefined, AUTH = fake ? `${fake}/token` : "https://oauth2.googleapis.com/token", API = fake ?? "https://www.googleapis.com";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], FOLDER = "application/vnd.google-apps.folder";

async function connect() {
  const s = setting(); if (!s) throw new MarketingError("Google Drive isn't connected yet. Download the file instead.");
  const res = await fetch(AUTH, { method: "POST", body: new URLSearchParams({ client_id: s.id, client_secret: s.secret, refresh_token: s.refresh, grant_type: "refresh_token" }), signal: AbortSignal.timeout(15_000) });
  const { access_token: token } = await res.json().catch(() => ({})) as { access_token?: string };
  if (!res.ok || !token) { console.error("[marketing] Drive sign-in failed", res.status); throw new MarketingError("Google Drive needs to be connected again. Download the file for now.", 502); }
  const call = async (path: string, init: RequestInit = {}) => {
    const r = await fetch(API + path, { ...init, headers: { ...init.headers as Record<string, string>, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30_000) });
    return { status: r.status, ok: r.ok, data: await r.json().catch(() => ({})) as { id?: string; webViewLink?: string; files?: { id: string }[] } };
  };
  return { call, root: s.folder };
}
type Call = Awaited<ReturnType<typeof connect>>["call"];
const failed = (status: number) => { console.error("[marketing] Drive said", status); return new MarketingError(status === 403 ? "Google Drive is full or won't allow it. Download the file for now." : "Google Drive didn't take it. Try again, or download the file.", 502); };

async function folder(call: Call, name: string, parent: string) {
  const q = `name = '${name}' and '${parent}' in parents and mimeType = '${FOLDER}' and trashed = false`, found = await call(`/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id)&pageSize=1`);
  if (!found.ok) throw failed(found.status); if (found.data.files?.[0]) return found.data.files[0].id;
  const made = await call("/drive/v3/files?fields=id", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, mimeType: FOLDER, parents: [parent] }) });
  if (!made.ok || !made.data.id) throw failed(made.status); return made.data.id;
}

/** Saving the same post again replaces its file instead of making a second one. */
export async function saveToDrive(postId: string, name: string, type: string, data: Buffer, today: string): Promise<{ url: string }> {
  const post = await getPost(postId); if (!post) throw new MarketingError("We can't find that post.", 404);
  const { call, root } = await connect(), row = await prisma.marketingPost.findUnique({ where: { id: postId }, select: { driveFileId: true } });
  let file: { id?: string; webViewLink?: string } | null = null;
  if (row?.driveFileId) { const r = await call(`/upload/drive/v3/files/${encodeURIComponent(row.driveFileId)}?uploadType=media&fields=id,webViewLink`, { method: "PATCH", headers: { "Content-Type": type }, body: new Uint8Array(data) }); if (r.ok) file = r.data; else if (r.status !== 404) throw failed(r.status); }
  if (!file) {
    const [year, month] = (post.plannedOn ?? today).split("-"), parent = await folder(call, `${month} ${MONTHS[+month - 1]}`, await folder(call, year, root)), edge = `bridge${crypto.randomUUID()}`;
    const body = Buffer.concat([Buffer.from(`--${edge}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [parent], description: "Made in Bridge" })}\r\n--${edge}\r\nContent-Type: ${type}\r\n\r\n`), data, Buffer.from(`\r\n--${edge}--`)]);
    const r = await call("/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink", { method: "POST", headers: { "Content-Type": `multipart/related; boundary=${edge}` }, body: new Uint8Array(body) });
    if (!r.ok || !r.data.id) throw failed(r.status); file = r.data;
  }
  const url = file.webViewLink ?? `https://drive.google.com/file/d/${file.id}/view`;
  await prisma.marketingPost.update({ where: { id: postId }, data: { driveFileId: file.id, driveUrl: url } });
  return { url };
}
