import type { Asset } from "@/lib/marketing/domain";
import type { Sources } from "@/components/graphics/canvas";

/** Ask Bridge for something. Problems come back as words a person can read. */
export async function api<T>(path: string, method = "GET", data?: unknown): Promise<T> {
  let res: Response;
  try { res = await fetch(`/api/marketing/${path}`, { method, ...(data instanceof FormData ? { body: data } : data === undefined ? {} : { body: JSON.stringify(data), headers: { "Content-Type": "application/json" } }) }); }
  catch { throw new Error("You're offline, or Bridge is. Your work is still here. Try again in a minute."); }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(res.status === 413 ? "That picture is too big. Try a smaller one." : body?.error === "Not found" || !body?.error ? "You may have been signed out. Open Bridge in a new tab, sign in, then try again." : body.error);
  return body as T;
}
export const message = (e: unknown) => (e instanceof Error ? e.message : "That didn't work. Try again.");
export const assetUrl = (id: string, small = false) => `/api/marketing/assets/${id}${small ? "?small" : ""}`;
export const sourcesOf = (assets: Asset[]): Sources => Object.fromEntries(assets.map((a) => [a.id, { url: assetUrl(a.id), cutout: a.cutout }]));
export const previewUrl = (p: { id: string; version: number }) => `/api/marketing/posts/${p.id}/preview?v=${p.version}`;

const loadFile = (f: File) => new Promise<HTMLImageElement>((done, fail) => { const i = new Image(), url = URL.createObjectURL(f); i.onload = () => { done(i); URL.revokeObjectURL(url); }; i.onerror = () => { URL.revokeObjectURL(url); fail(new Error("Your browser can't open that picture. Save it as a JPG or PNG first.")); }; i.src = url; });
const toBlob = (c: HTMLCanvasElement, type: string, q: number) => new Promise<Blob>((done, fail) => c.toBlob((b) => (b ? done(b) : fail(new Error("That picture didn't work. Try another one."))), type, q));
function shrink(i: HTMLImageElement, max: number) { const k = Math.min(1, max / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k)); const x = c.getContext("2d")!; x.imageSmoothingQuality = "high"; x.drawImage(i, 0, 0, c.width, c.height); return c; }

export type Ready = { file: Blob; thumb: Blob; width: number; height: number; cutout: boolean; tone: "light" | "dark"; url: string };
/** Shrinks a picture and draws it again. That also drops hidden details phones add, such as where it was taken. */
export async function prepare(picked: File): Promise<Ready> {
  if (!picked.type.startsWith("image/") && !/\.(jpe?g|png|webp|heic)$/i.test(picked.name)) throw new Error("Pick a picture. For a reel, upload its cover.");
  const image = await loadFile(picked), small = shrink(image, 480), { data } = small.getContext("2d")!.getImageData(0, 0, small.width, small.height);
  let clear = 0, light = 0; for (let i = 0; i < data.length; i += 4) { if (data[i + 3] < 128) clear++; light += (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255; }
  const count = data.length / 4, cutout = clear / count > 0.04;
  let file: Blob | null = null, full = small;
  for (const max of [2200, 1600, 1200, 900]) { full = shrink(image, max); file = await toBlob(full, cutout ? "image/webp" : "image/jpeg", 0.9); if (file.size < 3_800_000) break; }
  if (!file || file.size >= 3_800_000) throw new Error("That picture is too big. Try a smaller one.");
  return { file, thumb: await toBlob(small, cutout ? "image/webp" : "image/jpeg", 0.8), width: full.width, height: full.height, cutout, tone: light / count > 0.5 ? "light" : "dark", url: URL.createObjectURL(file) };
}
/** A small JPG for the planner. */
export async function coverOf(url: string) { const i = await new Promise<HTMLImageElement>((done, fail) => { const x = new Image(); x.onload = () => done(x); x.onerror = () => fail(new Error("That picture didn't load. Try again.")); x.src = url; }); const c = shrink(i, 720), flat = document.createElement("canvas"); flat.width = c.width; flat.height = c.height; const x = flat.getContext("2d")!; x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(c, 0, 0); return flat.toDataURL("image/jpeg", 0.86); }
