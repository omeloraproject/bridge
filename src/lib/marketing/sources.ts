import "server-only";
import { getAllActivities } from "@/lib/activitiesCache";
import { allProjects } from "@/lib/clubs/records";
import { prisma } from "@/lib/prisma";
import { publicPage } from "@/lib/urls";
import { shortDate } from "@/lib/clubs/domain";

/** Something in Bridge worth posting about. It only fills in the first draft. The record stays the source of the facts. */
export type Suggestion = { kind: string; id: string; title: string; note: string; template: string; text: Record<string, string> };
type Source = { kind: string; list: () => Promise<Suggestion[]> };
const text = (o: Record<string, string | null | undefined>) => Object.fromEntries(Object.entries(o).flatMap(([k, v]) => (v?.trim() ? [[k, v.trim()]] : [])));
const short = (s: string | null | undefined, max = 200) => { const t = (s ?? "").replace(/\s+/g, " ").trim(); if (t.length <= max) return t; const cut = t.slice(0, max), stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! ")); return stop > 60 ? cut.slice(0, stop + 1) : `${cut.slice(0, cut.lastIndexOf(" "))}…`; };

/** Add a kind of record by adding a source here. Nothing else needs to change. */
const SOURCES: Source[] = [
  {
    kind: "activity", list: async () => (await getAllActivities()).filter((a) => a.status === "Active").slice(0, 12).map((a) => ({
      kind: "activity", id: a.id, title: a.name, note: "Open to volunteers", template: "opportunity",
      text: text({ title: a.name, label: "Volunteer opportunity", body: short(a.description), org: a.platform === "Bridge" ? "" : a.platform, date: a.endDate?.slice(0, 10), cta: "Sign up at the link in our bio" }),
    })),
  },
  {
    kind: "project", list: async () => (await allProjects()).filter((p) => p.open).map((p) => ({
      kind: "project", id: p.id, title: p.name, note: "Open project", template: "project-launch",
      text: text({ title: p.name, label: "New project", body: short(p.summary), cta: "Bring your club in" }),
    })),
  },
  {
    // Only what's already on the club's public page.
    kind: "fundraiser", list: async () => (await prisma.clubFundraiser.findMany({ where: { status: "published", slug: { not: null } }, select: { id: true, title: true, teamName: true, projectName: true, eventDate: true, slug: true }, orderBy: { publishedAt: "desc" }, take: 8 })).map((f) => ({
      kind: "fundraiser", id: f.id, title: `${f.teamName}: ${f.title}`, note: f.eventDate ? shortDate(f.eventDate) : "Live now", template: "club-joins",
      text: text({ title: `*${f.teamName}* is in!`, label: "New club", body: `${f.title}, for ${f.projectName}.`, cta: `Give at ${publicPage(f.slug!).replace(/^https?:\/\//, "")}`.length <= 60 ? `Give at ${publicPage(f.slug!).replace(/^https?:\/\//, "")}` : "Give at the link in our bio" }),
    })),
  },
];
/** Ideas from Bridge that don't have a post yet. One source being down doesn't hide the others. */
export async function suggestions(done: { sourceKind: string | null; sourceId: string | null }[]): Promise<Suggestion[]> {
  const used = new Set(done.map((p) => `${p.sourceKind}:${p.sourceId}`));
  const lists = await Promise.all(SOURCES.map((s) => s.list().catch((e) => { console.error(`[marketing] ${s.kind} ideas`, e); return []; })));
  return lists.flat().filter((s) => !used.has(`${s.kind}:${s.id}`));
}
export async function suggestion(key: string): Promise<Suggestion | null> {
  const [kind, id] = key.split(":"), source = SOURCES.find((s) => s.kind === kind);
  return source ? (await source.list().catch(() => [])).find((s) => s.id === id) ?? null : null;
}
