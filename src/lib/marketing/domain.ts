import { assetsIn, assetsNamed, templateById, type Design, type FormatId } from "../../graphics/index.ts";

/* The rules for posts. No database here, so the Studio, the Planner and the tests share them. */

export const STATUSES = ["draft", "approved", "published"] as const;
export type Status = (typeof STATUSES)[number];
/** "Scheduled" isn't saved anywhere. It's an approved post that has a date, so the two can't disagree. */
export type State = Status | "scheduled";
export const STATE_LABEL: Record<State, string> = { draft: "Draft", approved: "Approved", scheduled: "Scheduled", published: "Published" };
export const stateOf = (p: { status: string; plannedOn?: string | null }): State => (p.status === "approved" && p.plannedOn ? "scheduled" : (p.status as Status));

const MOVES: Record<Status, Status[]> = { draft: ["approved"], approved: ["draft", "published"], published: ["approved"] };
export const canMove = (from: string, to: string) => !!MOVES[from as Status]?.includes(to as Status);

export const KINDS = { design: "Graphic", photo: "Photo", reel: "Reel" } as const;
export type Kind = keyof typeof KINDS;
export const isKind = (v: unknown): v is Kind => typeof v === "string" && v in KINDS;

/** What the Studio and Planner get. Pictures are fetched on their own. */
export type Post = {
  id: string; kind: Kind; title: string; template: string | null; design: Design | null; format: FormatId; caption: string; altText: string; coverAssetId: string | null; status: Status;
  /** Made with a layout, color or background we no longer have, so it opens with the closest ones. Its saved picture still shows the old look. */ redrawn: boolean;
  plannedOn: string | null; plannedTime: string | null; url: string | null; sourceKind: string | null; sourceId: string | null; driveUrl: string | null; version: number;
  updatedBy: string; approvedBy: string | null; hasPreview: boolean;
};
export type Asset = {
  id: string; kind: "photo" | "background"; name: string; width: number; height: number; cutout: boolean; tone: "light" | "dark" | null;
  source: string; showsMinors: boolean; permission: Permission; permissionNote: string;
};
export type Permission = "yes" | "asking" | "no";
export const isPermission = (v: unknown): v is Permission => v === "yes" || v === "asking" || v === "no";

/** A real calendar day, or null. */
export const readDay = (v: unknown) => { if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null; const d = new Date(`${v}T00:00:00Z`); return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === v ? v : null; };
export const readTime = (v: unknown) => (typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : null);
/** A link to a post on Instagram. */
export const readPostUrl = (v: unknown) => { try { const u = new URL(String(v)); return u.protocol === "https:" && /^(www\.)?instagram\.com$/.test(u.hostname) && /^\/([\w.]+\/)?(p|reel|reels|tv|stories)\//.test(u.pathname) ? `https://www.instagram.com${u.pathname}` : null; } catch { return null; } };

/** What's wrong with a photo's permission, in words, or null when it can be used. */
export function permissionProblem(a: Pick<Asset, "name" | "permission" | "source" | "showsMinors" | "permissionNote">) {
  if (a.permission === "no") return `We can't use "${a.name}". Pick another photo.`;
  if (a.permission !== "yes") return `Check that we can use "${a.name}".`;
  if (!a.source.trim()) return `Say who took or sent "${a.name}".`;
  if (a.showsMinors && !a.permissionNote.trim()) return `Say who gave permission for "${a.name}". It shows someone under 18.`;
  return null;
}
export const assetsOf = (p: Pick<Post, "design" | "coverAssetId">) => [...new Set([...(p.design ? assetsIn(p.design) : []), ...(p.coverAssetId ? [p.coverAssetId] : [])])];

/**
 * Whether taking back permission for a photo affects a post. When we can't be sure what the saved picture shows, because the design is older or can't be read, every photo it names counts.
 */
export const mayShow = (p: Pick<Post, "design" | "coverAssetId" | "redrawn">, saved: unknown, asset: string) => assetsOf(p).includes(asset) || ((p.redrawn || !p.design) && assetsNamed(saved).includes(asset));

/** Everything to fix before a post can be approved. Checked on the server too. */
export function beforeApproval(p: Pick<Post, "kind" | "design" | "coverAssetId" | "caption" | "hasPreview"> & { redrawn?: boolean }, assets: Asset[]): string[] {
  const out: string[] = [];
  if (p.kind === "design") {
    if (!p.design) return ["Make the graphic first."];
    const template = templateById(p.design.template);
    for (const f of template.fields) if (f.required && !p.design.text[f.id]?.trim()) out.push(`Fill in "${f.label}".`);
    for (const s of template.photos) if (s.required && !p.design.photos[s.id]) out.push(`Add the ${s.label.toLowerCase()}.`);
  }
  if (p.redrawn) out.push("Its look has changed since it was made. Open it in the Studio, check it and save it first.");
  if (!p.hasPreview) out.push(p.kind === "design" ? "Save it once so there's a picture to check." : "Add a cover picture.");
  for (const id of assetsOf(p)) { const a = assets.find((x) => x.id === id), problem = a ? permissionProblem(a) : "One of the photos was deleted. Pick another one."; if (problem) out.push(problem); }
  if (!p.caption.trim()) out.push("Write a caption.");
  return [...new Set(out)];
}

/** Newest first, like Instagram. Things without a date aren't in it. */
export const byDate = (a: Pick<Post, "plannedOn" | "plannedTime" | "id">, b: Pick<Post, "plannedOn" | "plannedTime" | "id">) =>
  `${a.plannedOn} ${a.plannedTime ?? "12:00"} ${a.id}`.localeCompare(`${b.plannedOn} ${b.plannedTime ?? "12:00"} ${b.id}`);

/**
 * Move one post to another's place in the grid. The dates stay where they are and the posts between shift by one,
 * so the days we post on don't change. Published posts never move. Returns only the posts that changed.
 */
export function reorder<T extends Pick<Post, "id" | "plannedOn" | "plannedTime" | "status">>(posts: T[], id: string, target: string) {
  const line = posts.filter((p) => p.plannedOn && p.status !== "published").sort(byDate), from = line.findIndex((p) => p.id === id), to = line.findIndex((p) => p.id === target);
  if (from < 0 || to < 0 || from === to) return [];
  const slots = line.map((p) => ({ plannedOn: p.plannedOn, plannedTime: p.plannedTime })), next = [...line]; next.splice(to, 0, next.splice(from, 1)[0]);
  return next.flatMap((p, i) => (p.plannedOn === slots[i].plannedOn && p.plannedTime === slots[i].plannedTime ? [] : [{ id: p.id, ...slots[i] }]));
}

export const INSTAGRAM_CAPTION = 2200;
/** "Sat, Jan 23" or "Sat, Jan 23, 5:00 pm". */
export function dayLabel(day: string, time?: string | null) {
  const d = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
  if (!time) return d; const [h, m] = time.split(":").map(Number); return `${d}, ${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}
