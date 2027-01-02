import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { collectedBy } from "./event-rules";
import { airtableLines, keptById, onlyInBridge, withoutTotal } from "./project-money";
import { links, num, read, str } from "./records";

/** A donation we've checked that hasn't been refunded. */
export const isVerified = (fields: Record<string, unknown>) => str(fields.Status) === "Verified" && !str(fields["Refunded At"]);

/** What these fundraisers leave for their projects, by ID. It looks up the other clubs in each event, so a club's own page agrees with ours to the cent. */
export async function keptFor(pages: { id: string; sharedEventId: string | null }[]) {
  const events = pages.flatMap((f) => f.sharedEventId ?? []);
  return keptById(pages.length ? await prisma.clubFundraiser.findMany({ where: { OR: [{ id: { in: pages.map((f) => f.id) } }, { sharedEventId: { in: events } }] }, include: { payments: { include: { lines: true } }, costs: true } }) : []);
}

/** How Airtable's money and ours fit together: what only it knows, what only we know, and what nobody has filled in. */
export const bothSides = cache(async () => {
  const [rows, pages, history, donations, own] = await Promise.all([read("Fundraisers"), read("Team Fundraisers"), read("Teams History"), read("Donations"),
    prisma.clubFundraiser.findMany({ select: { airtableId: true, participationId: true, status: true, payments: true } })]);
  const here = new Map(own.flatMap((f) => (f.airtableId ? [[f.airtableId, f] as const] : []))), counted = new Map([...here].map(([id, f]) => [id, collectedBy([f])])), replaced = new Set(own.map((f) => f.participationId));
  const older = pages.filter((p) => !here.has(p.id)), gifts = new Map<string, number>(), loose: { projectId: string; cents: number }[] = [];
  for (const d of donations) if (isVerified(d.fields)) for (const id of links(d.fields["Linked Team Project"]).slice(0, 1)) gifts.set(id, (gifts.get(id) ?? 0) + Math.round(num(d.fields.Value) * 100));
  for (const p of older) counted.set(p.id, gifts.get(p.id) ?? 0);
  // What a club reported beyond its donations is already on its project's card. Its first page stands for it.
  for (const h of history) {
    if (str(h.fields.Cancelled) || (!str(h.fields.Key).startsWith("phase1:") && replaced.has(h.id))) continue;
    const mine = older.filter((p) => links(p.fields["Teams History"]).includes(h.id)), got = mine.reduce((n, p) => n + (gifts.get(p.id) ?? 0), 0), more = num(h.fields["Reported Cents"]) - got;
    if (mine[0] && more > 0) counted.set(mine[0].id, (counted.get(mine[0].id) ?? 0) + more);
    else if (more > 0) loose.push({ projectId: links(h.fields.Project)[0] ?? "", cents: more });
  }
  const online = new Set(here.keys());
  return { lines: airtableLines(rows, pages, counted, online), onlyHere: onlyInBridge(rows, pages, counted, online, loose), untotaled: withoutTotal(rows) };
});
/** Everything raised that only Airtable knows about. Bridge adds it to what it collected itself, so both show one total. */
export const otherMoney = async () => (await bothSides()).lines;
