import "server-only";
import { Prisma, type MarketingAsset, type MarketingPost } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assetsNamed, openDesign, readDesign, type FormatId } from "@/graphics";
import { assetsOf, beforeApproval, canMove, INSTAGRAM_CAPTION, isKind, isPermission, mayShow, permissionProblem, readDay, readPostUrl, readTime, type Asset, type Kind, type Permission, type Post, type Status } from "./domain";

/** A problem the person can fix. Its words are shown to them. */
export class MarketingError extends Error { constructor(message: string, readonly status = 400) { super(message); } }

type Row = MarketingPost & { preview: { postId: string } | null };
const withPreview = { preview: { select: { postId: true } } } as const;
const toPost = (r: Row): Post => ({
  id: r.id, kind: r.kind as Kind, title: r.title, template: r.template, ...openDesign(r.design), format: r.format as FormatId, caption: r.caption, altText: r.altText, coverAssetId: r.coverAssetId, status: r.status as Status,
  plannedOn: r.plannedOn, plannedTime: r.plannedTime, url: r.url, sourceKind: r.sourceKind, sourceId: r.sourceId, driveUrl: r.driveUrl, version: r.version, updatedBy: r.updatedBy, approvedBy: r.approvedBy, hasPreview: !!r.preview,
});
const toAsset = (r: MarketingAsset): Asset => ({ id: r.id, kind: r.kind as Asset["kind"], name: r.name, width: r.width, height: r.height, cutout: r.cutout, tone: r.tone as Asset["tone"], source: r.source, showsMinors: r.showsMinors, permission: r.permission as Permission, permissionNote: r.permissionNote });

export const allPosts = async () => (await prisma.marketingPost.findMany({ include: withPreview, orderBy: { updatedAt: "desc" }, take: 500 })).map(toPost);
export const getPost = async (id: string) => { const r = await prisma.marketingPost.findUnique({ where: { id }, include: withPreview }); return r && toPost(r); };
export const allAssets = async () => (await prisma.marketingAsset.findMany({ orderBy: { createdAt: "desc" }, take: 500 })).map(toAsset);

/** Pictures arrive as bytes from a browser, so look at the bytes, not the name it gave them. */
export function pictureType(b: Uint8Array) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return "image/png";
  const word = (at: number) => String.fromCharCode(...b.slice(at, at + 4));
  return word(0) === "RIFF" && word(8) === "WEBP" ? "image/webp" : null;
}
const PREVIEW_LIMIT = 900_000, FILE_LIMIT = 4_000_000;
function readPreview(v: unknown) {
  if (v === undefined || v === null) return null;
  const data = typeof v === "string" && v.length < PREVIEW_LIMIT * 1.4 ? Buffer.from(v.replace(/^data:[\w/]+;base64,/, ""), "base64") : null, type = data && pictureType(data);
  if (!data || !type) throw new MarketingError("That picture didn't come through. Try again.");
  return { type, data };
}
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, max) : "");
const refId = (v: unknown) => (typeof v === "string" && /^[\w-]{1,40}$/.test(v) ? v : null);

/** Make a post, or save over one. Changing an approved post sends it back to draft, so what goes out is what was approved. */
export async function savePost(id: string | null, input: Record<string, unknown>, by: string): Promise<Post> {
  const kind = isKind(input.kind) ? input.kind : "design", design = kind === "design" ? readDesign(input.design) : null;
  if (kind === "design" && !design) throw new MarketingError("That design didn't come through. Refresh the page and try again.");
  const preview = readPreview(input.preview), caption = text(input.caption, INSTAGRAM_CAPTION), altText = text(input.altText, 1000), coverAssetId = kind === "design" ? null : refId(input.coverAssetId);
  const title = text(input.title, 120) || "Untitled", content = { title, caption, altText, coverAssetId, template: design?.template ?? null, format: design?.format ?? "portrait", design: (design ?? Prisma.DbNull) as Prisma.InputJsonValue | typeof Prisma.DbNull };
  if (!id) {
    // Something that's already on Instagram goes straight in as published. There's nothing left to approve.
    const live = input.live === true && kind !== "design", day = readDay(input.plannedOn), url = input.url ? readPostUrl(input.url) : null;
    if (input.url && !url) throw new MarketingError("Paste the link to the post on Instagram.");
    if (live && !day) throw new MarketingError("Pick the day it was posted.");
    if (live && day! > today()) throw new MarketingError("That day hasn't happened yet.");
    if (kind !== "design" && !preview) throw new MarketingError("Add a cover picture.");
    const row = await prisma.marketingPost.create({
      data: { ...content, kind, plannedOn: day, plannedTime: day ? readTime(input.plannedTime) : null, url, status: live ? "published" : "draft", publishedAt: live ? new Date(`${day}T17:00:00Z`) : null, sourceKind: refId(input.sourceKind), sourceId: refId(input.sourceId), createdBy: by, updatedBy: by, ...(preview ? { preview: { create: preview } } : {}) },
      include: withPreview,
    });
    return toPost(row);
  }
  return prisma.$transaction(async (tx) => {
    const old = await tx.marketingPost.findUnique({ where: { id }, include: withPreview });
    if (!old) throw new MarketingError("We can't find that post. It may have been deleted.", 404);
    const before = toPost(old), same = !before.redrawn && before.caption === caption && before.altText === altText && before.coverAssetId === coverAssetId && JSON.stringify(before.design) === JSON.stringify(design);
    if (before.kind !== kind) throw new MarketingError("That post is a different kind.");
    if (before.status === "published" && JSON.stringify(before.design) !== JSON.stringify(design)) throw new MarketingError("This one is already on Instagram. Make a copy to change the graphic.");
    const back = before.status === "approved" && !same;
    const { count } = await tx.marketingPost.updateMany({ where: { id, version: Number(input.version) || 0 }, data: { ...content, /* The graphic is already posted, so keep the design it was made with. */ ...(before.status === "published" ? { design: undefined } : {}), version: { increment: 1 }, updatedBy: by, ...(back ? { status: "draft", approvedBy: null, approvedAt: null } : {}) } });
    if (!count) throw new MarketingError("Someone else changed this while you had it open. Copy anything you need, then refresh the page.", 409);
    if (preview) await tx.marketingPreview.upsert({ where: { postId: id }, create: { postId: id, ...preview }, update: preview });
    return toPost((await tx.marketingPost.findUnique({ where: { id }, include: withPreview }))!);
  });
}
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());

/** Approve, send back to draft, or mark as published. The checks run here, so no button can skip them. */
export async function movePost(id: string, to: unknown, by: string, link?: unknown): Promise<Post> {
  return prisma.$transaction(async (tx) => {
    const row = await tx.marketingPost.findUnique({ where: { id }, include: withPreview }); if (!row) throw new MarketingError("We can't find that post. It may have been deleted.", 404);
    const post = toPost(row); if (typeof to !== "string" || !canMove(post.status, to)) throw new MarketingError("That post already moved on. Refresh the page to see where it is.", 409);
    if (to === "approved" && post.status === "draft") {
      const assets = (await tx.marketingAsset.findMany({ where: { id: { in: assetsOf(post) } } })).map(toAsset), problems = beforeApproval(post, assets);
      if (problems.length) throw new MarketingError(problems.join(" "));
    }
    const url = to === "published" && link ? readPostUrl(link) : null; if (to === "published" && link && !url) throw new MarketingError("Paste the link to the post on Instagram, or leave it blank.");
    const { count } = await tx.marketingPost.updateMany({ where: { id, status: post.status, version: post.version }, data: {
      status: to, version: { increment: 1 }, updatedBy: by,
      ...(to === "draft" ? { approvedBy: null, approvedAt: null } : to === "approved" && post.status === "draft" ? { approvedBy: by, approvedAt: new Date() } : to === "approved" ? { publishedAt: null, url: null } : { publishedAt: new Date(), url, plannedOn: post.plannedOn ?? today() }),
    } });
    if (!count) throw new MarketingError("Someone else just changed this. Refresh the page.", 409);
    return toPost((await tx.marketingPost.findUnique({ where: { id }, include: withPreview }))!);
  });
}

/** Set dates, for one post or several at once when they trade places. Dates can change after approval. The post itself can't. */
export async function planPosts(input: unknown, by: string) {
  const moves = Array.isArray(input) ? input.slice(0, 200) : [], clean = moves.map((m) => ({ id: refId(m?.id), day: m?.plannedOn === null ? null : readDay(m?.plannedOn), time: readTime(m?.plannedTime), clear: m?.plannedOn === null }));
  if (!clean.length || clean.some((m) => !m.id || (!m.day && !m.clear))) throw new MarketingError("Pick a real date.");
  await prisma.$transaction(async (tx) => {
    for (const m of clean) {
      const { count } = await tx.marketingPost.updateMany({ where: { id: m.id!, status: { not: "published" } }, data: { plannedOn: m.day, plannedTime: m.day ? m.time : null, updatedBy: by, version: { increment: 1 } } });
      if (!count) throw new MarketingError("One of those posts is already published or was deleted. Refresh the page.", 409);
    }
  });
}

export async function deletePost(id: string) {
  const { count } = await prisma.marketingPost.deleteMany({ where: { id, status: "draft" } });
  if (!count) throw new MarketingError("Only drafts can be deleted. Send it back to draft first.", 409);
}
export async function copyPost(id: string, by: string) {
  const old = await prisma.marketingPost.findUnique({ where: { id }, include: { preview: true } }); if (!old) throw new MarketingError("We can't find that post.", 404);
  const row = await prisma.marketingPost.create({ data: { kind: old.kind, title: old.title, template: old.template, design: old.design ?? Prisma.DbNull, format: old.format, caption: old.caption, altText: old.altText, coverAssetId: old.coverAssetId, sourceKind: old.sourceKind, sourceId: old.sourceId, createdBy: by, updatedBy: by, ...(old.preview ? { preview: { create: { type: old.preview.type, data: old.preview.data } } } : {}) }, include: withPreview });
  return toPost(row);
}

function details(form: Record<string, unknown>, by: string) {
  const permission = isPermission(form.permission) ? form.permission : "asking";
  return { name: text(form.name, 120) || "Photo", source: text(form.source, 200), showsMinors: form.showsMinors === true || form.showsMinors === "true", permission, permissionNote: text(form.permissionNote, 300), permissionBy: permission === "yes" ? by : null, permissionAt: permission === "yes" ? new Date() : null };
}
export async function addAsset(form: FormData, by: string): Promise<Asset> {
  const bytes = async (name: string, limit: number) => { const f = form.get(name); if (!(f instanceof Blob) || !f.size) throw new MarketingError("Pick a picture first."); if (f.size > limit) throw new MarketingError("That picture is too big. Try a smaller one."); return Buffer.from(await f.arrayBuffer()); };
  const data = await bytes("file", FILE_LIMIT), thumb = await bytes("thumb", 400_000), type = pictureType(data);
  if (!type || !pictureType(thumb)) throw new MarketingError("Use a JPG, PNG or WebP picture.");
  const size = (name: string) => { const n = Math.round(Number(form.get(name))); if (!(n >= 1 && n <= 12_000)) throw new MarketingError("We couldn't read that picture's size."); return n; };
  const kind = form.get("kind") === "background" ? "background" : "photo";
  return toAsset(await prisma.marketingAsset.create({ data: { ...details(Object.fromEntries(form), by), kind, type, width: size("width"), height: size("height"), cutout: form.get("cutout") === "true", tone: kind === "background" ? (form.get("tone") === "dark" ? "dark" : "light") : null, uploadedBy: by, file: { create: { data, thumb } } } }));
}
/** Taking permission back pulls every approved post that uses the photo back to draft. */
export async function editAsset(id: string, form: Record<string, unknown>, by: string): Promise<{ asset: Asset; pulled: string[] }> {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.marketingAsset.updateMany({ where: { id }, data: details(form, by) }); if (!count) throw new MarketingError("We can't find that photo.", 404);
    const asset = toAsset((await tx.marketingAsset.findUnique({ where: { id } }))!), pulled: string[] = [];
    for (const row of await tx.marketingPost.findMany({ where: { status: "approved" }, include: withPreview })) {
      const post = toPost(row); if (!mayShow(post, row.design, id) || !permissionProblem(asset)) continue;
      await tx.marketingPost.update({ where: { id: post.id }, data: { status: "draft", approvedBy: null, approvedAt: null, version: { increment: 1 }, updatedBy: by } }); pulled.push(post.title);
    }
    return { asset, pulled };
  });
}
/** Deletes the picture itself, not just its place in the list. */
export async function deleteAsset(id: string) {
  const using = (await prisma.marketingPost.findMany({ where: { status: { not: "published" } }, select: { title: true, design: true, coverAssetId: true } })).filter((p) => p.coverAssetId === id || assetsNamed(p.design).includes(id));
  if (using.length) throw new MarketingError(`It's in ${using.map((p) => `"${p.title}"`).slice(0, 3).join(", ")}. Take it out of there first.`, 409);
  const { count } = await prisma.marketingAsset.deleteMany({ where: { id } }); if (!count) throw new MarketingError("We can't find that photo.", 404);
}
