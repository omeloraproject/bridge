import "server-only";
import { prisma } from "@/lib/prisma";
import { median, moneyFor } from "./domain";
import { isIn } from "./event-rules";
import { bothSides, isVerified, otherMoney } from "./other-money";
import { addUp, giftProject, keptById } from "./project-money";
import { clubsNamed, allProjects, links, num, read, str } from "./records";

const DAY = 86_400_000;

/** How the season is going. Counts clubs and dollars, never people. */
export async function seasonNumbers() {
  const [registrations, events, fundraisers, projects, history, { lines, onlyHere, untotaled }, pages, donations] = await Promise.all([
    prisma.clubRegistration.findMany({ select: { status: true, teamId: true, verifiedAt: true } }),
    prisma.clubEvent.findMany({ select: { kind: true, actor: true, teamId: true, fundraiserId: true } }),
    prisma.clubFundraiser.findMany({ include: { payments: { include: { lines: true } }, costs: true } }), allProjects(), read("Teams History"), bothSides(), read("Team Fundraisers"), read("Donations"),
  ]), kept = keptById(fundraisers);
  // A cancelled page's money goes back to its buyers, so it was never raised.
  const counted = fundraisers.filter(isIn);
  // Donations for no project in particular. One made on a Bridge page is already in its payments.
  const known = new Set(projects.map((p) => p.id)), here = new Set(fundraisers.map((f) => f.airtableId).filter(Boolean)), pagesById = new Map(pages.map((p) => [p.id, p]));
  const general = donations.filter((d) => isVerified(d.fields) && !links(d.fields["Linked Team Project"]).some((id) => here.has(id)) && !giftProject(d, pagesById, known)).reduce((n, d) => n + Math.round(num(d.fields.Value) * 100), 0);
  const loose = addUp(lines.filter((l) => !known.has(l.projectId ?? "")));
  const teams = (kind: string) => new Set(events.filter((e) => e.kind === kind && e.teamId).map((e) => e.teamId!));
  const activated = teams("club_activated"), launched = fundraisers.filter((f) => f.publishedAt), launchedTeams = new Set(launched.map((f) => f.teamId));
  const verified = registrations.filter((r) => r.verifiedAt), registeredTeams = new Set(verified.filter((r) => r.status === "approved").map((r) => r.teamId));
  const collected = launched.filter(isIn).map((f) => ({ teamId: f.teamId, cents: moneyFor(f.payments).collected }));
  const total = collected.reduce((n, c) => n + c.cents, 0), earning = new Set(collected.filter((c) => c.cents > 0).map((c) => c.teamId));
  const firstLaunch = new Map<string, number>();
  for (const f of launched) firstLaunch.set(f.teamId, Math.min(firstLaunch.get(f.teamId) ?? Infinity, f.publishedAt!.getTime()));
  const toLaunch = verified.flatMap((r) => (r.teamId && r.status === "approved" && firstLaunch.has(r.teamId) ? [Math.max(0, firstLaunch.get(r.teamId)! - r.verifiedAt!.getTime()) / DAY] : []));
  const toBank = fundraisers.flatMap((f) => f.payments.flatMap((p) => (p.settledAt ? [(p.settledAt.getTime() - p.paidAt.getTime()) / DAY] : [])));
  const open = new Set(projects.filter((p) => p.open).map((p) => p.id));
  const inOpen = new Set(history.filter((h) => open.has(links(h.fields.Project)[0])).flatMap((h) => links(h.fields.Team)));
  const inPast = new Set(history.filter((h) => !open.has(links(h.fields.Project)[0])).flatMap((h) => links(h.fields.Team)));
  const share = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "–"), days = (list: number[]) => { const m = median(list); return m === null ? "–" : m < 1 ? "Under a day" : `${Math.round(m)} ${Math.round(m) === 1 ? "day" : "days"}`; };
  return {
    /** Paid through Bridge. The net adds up to the clubs' own, to the cent. */ money: { ...moneyFor(counted.flatMap((f) => f.payments)), net: counted.reduce((n, f) => n + (kept.get(f.id) ?? 0), 0) },
    /** From fundraisers for several projects, or none, and donations for no project in particular, so no one project can be credited with it. */ shared: { ...loose, raised: loose.raised + general, kept: loose.kept + general },
    /** Counted here and missing from Airtable's fundraiser totals. */ onlyHere: projects.flatMap((p) => (onlyHere.get(p.id) ? [{ name: p.name, cents: onlyHere.get(p.id)! }] : [])), untotaled,
    projected: fundraisers.filter((f) => ["in_review", "approved", "published"].includes(f.status)).reduce((n, f) => n + f.goalCents, 0),
    averagePerClub: earning.size ? Math.round(total / earning.size) : null,
    rows: [
      ["Clubs registered", verified.length], ["Clubs that completed setup", activated.size],
      ["Share of registered clubs that completed setup", share([...registeredTeams].filter((t) => t && activated.has(t)).length, registeredTeams.size)],
      ["Share of those clubs that launched a fundraiser", share([...activated].filter((t) => launchedTeams.has(t)).length, activated.size)],
      ["Fundraisers finished", fundraisers.filter((f) => f.status === "ended").length],
      ["Typical time from registration to first fundraiser", days(toLaunch)], ["Typical time for a payment to be deposited", days(toBank)],
      ["Unable to join due to online payments", events.filter((e) => e.kind === "policy_declined").length],
      ["Clubs in an open project that have taken part before", share([...inOpen].filter((t) => inPast.has(t)).length, inOpen.size)],
    ].filter(([, value]) => value && value !== "–" && value !== "0%") as [string, string | number][],
    byProject: projects.map((p) => { const own = counted.filter((f) => f.projectId === p.id); return { project: p, clubs: new Set(history.filter((h) => links(h.fields.Project).includes(p.id)).flatMap((h) => links(h.fields.Team))).size, live: own.filter((f) => f.status === "published").length }; }),
  };
}

/** Everything reported that we haven't received. */
export const owedCents = (rows: { reported: number; received: number }[]) => rows.reduce((n, o) => n + o.reported - o.received, 0);
/** Clubs that told us they raised more than has arrived, by our verified donations, and amounts in Airtable that nobody has confirmed. */
export async function outstanding() {
  const [history, pages, donations, clubs, projects, own] = await Promise.all([read("Teams History"), read("Team Fundraisers"), read("Donations"), read("Teams History").then((all) => clubsNamed(all.filter((h) => num(h.fields["Reported Cents"])).flatMap((h) => links(h.fields.Team)))), allProjects(), prisma.clubFundraiser.findMany({ where: { airtableId: { not: null } }, select: { airtableId: true } })]);
  const [events, lines] = await Promise.all([prisma.clubEvent.findMany({ where: { kind: { in: ["money_arrived", "money_undone"] } }, orderBy: { at: "asc" } }), otherMoney()]);
  const phase2 = new Set(own.map((f) => f.airtableId));
  const typed = lines.filter((l) => !l.received && l.cents).map((l) => ({ id: l.id, teamId: "", club: l.name, projectId: l.projectId ?? "", project: projects.find((p) => p.id === l.projectId)?.name ?? "Not credited to one project", reported: l.cents, received: 0, submitted: "" }));
  return [...typed, ...history.flatMap((h) => {
    const reported = num(h.fields["Reported Cents"]);
    if (!reported) return [];
    const mine = new Set(pages.filter((p) => !phase2.has(p.id) && links(p.fields["Teams History"]).includes(h.id)).map((p) => p.id));
    const received = Math.round(donations.filter((d) => isVerified(d.fields) && links(d.fields["Linked Team Project"]).some((id) => mine.has(id))).reduce((n, d) => n + num(d.fields.Value) * 100, 0));
    const teamId = links(h.fields.Team)[0];
    // Staff already saw this money arrive.
    if (events.filter((e) => e.teamId === teamId && e.projectId === links(h.fields.Project)[0]).pop()?.kind === "money_arrived") return [];
    return reported > received ? [{ id: h.id, teamId, club: clubs.find((c) => c.id === teamId)?.name ?? "A club", projectId: links(h.fields.Project)[0] ?? "", project: projects.find((p) => p.id === links(h.fields.Project)[0])?.name ?? "", reported, received, submitted: str(h.fields["Funds Submitted"]) }] : [];
  })].sort((a, b) => b.reported - b.received - (a.reported - a.received));
}
