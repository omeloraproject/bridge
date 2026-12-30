import "server-only";
import { prisma } from "@/lib/prisma";
import { costsOf, median, moneyFor } from "./domain";
import { clubsNamed, allProjects, links, num, read, str } from "./records";

const DAY = 86_400_000;

/** How the season is going. Counts clubs and dollars, never people. */
export async function seasonNumbers() {
  const [registrations, events, fundraisers, projects, history] = await Promise.all([
    prisma.clubRegistration.findMany({ select: { status: true, teamId: true, verifiedAt: true } }),
    prisma.clubEvent.findMany({ select: { kind: true, actor: true, teamId: true, fundraiserId: true } }),
    prisma.clubFundraiser.findMany({ include: { payments: { include: { lines: true } }, costs: true } }), allProjects(), read("Teams History"),
  ]);
  const teams = (kind: string) => new Set(events.filter((e) => e.kind === kind && e.teamId).map((e) => e.teamId!));
  const activated = teams("club_activated"), launched = fundraisers.filter((f) => f.publishedAt), launchedTeams = new Set(launched.map((f) => f.teamId));
  const verified = registrations.filter((r) => r.verifiedAt), registeredTeams = new Set(verified.filter((r) => r.status === "approved").map((r) => r.teamId));
  const collected = launched.map((f) => ({ teamId: f.teamId, cents: moneyFor(f.payments).collected }));
  const total = collected.reduce((n, c) => n + c.cents, 0), earning = new Set(collected.filter((c) => c.cents > 0).map((c) => c.teamId));
  const firstLaunch = new Map<string, number>();
  for (const f of launched) firstLaunch.set(f.teamId, Math.min(firstLaunch.get(f.teamId) ?? Infinity, f.publishedAt!.getTime()));
  const toLaunch = verified.flatMap((r) => (r.teamId && r.status === "approved" && firstLaunch.has(r.teamId) ? [Math.max(0, firstLaunch.get(r.teamId)! - r.verifiedAt!.getTime()) / DAY] : []));
  const toBank = fundraisers.flatMap((f) => f.payments.flatMap((p) => (p.settledAt ? [(p.settledAt.getTime() - p.paidAt.getTime()) / DAY] : [])));
  const staffSteps = events.filter((e) => e.actor === "staff" && e.fundraiserId).length;
  const open = new Set(projects.filter((p) => p.open).map((p) => p.id));
  const inOpen = new Set(history.filter((h) => open.has(links(h.fields.Project)[0])).flatMap((h) => links(h.fields.Team)));
  const inPast = new Set(history.filter((h) => !open.has(links(h.fields.Project)[0])).flatMap((h) => links(h.fields.Team)));
  const share = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "–"), days = (list: number[]) => { const m = median(list); return m === null ? "–" : m < 1 ? "Under a day" : `${Math.round(m)} ${Math.round(m) === 1 ? "day" : "days"}`; };
  return {
    money: moneyFor(fundraisers.flatMap((f) => f.payments), fundraisers.flatMap(costsOf)),
    projected: fundraisers.filter((f) => ["in_review", "approved", "published"].includes(f.status)).reduce((n, f) => n + f.goalCents, 0),
    averagePerClub: earning.size ? Math.round(total / earning.size) : null,
    rows: [
      ["Clubs registered", verified.length], ["Clubs set up", activated.size],
      ["Registered clubs that finished setup", share([...registeredTeams].filter((t) => t && activated.has(t)).length, registeredTeams.size)],
      ["Set-up clubs that launched a fundraiser", share([...activated].filter((t) => launchedTeams.has(t)).length, activated.size)],
      ["Fundraisers finished", fundraisers.filter((f) => f.status === "ended").length],
      ["Registration to first launch (middle club)", days(toLaunch)], ["Payment to bank (middle payment)", days(toBank)],
      ["Staff steps per launched fundraiser", launched.length ? (staffSteps / launched.length).toFixed(1) : "–"],
      ["Couldn't join because of online payments", events.filter((e) => e.kind === "policy_declined").length],
      ["Clubs in an open project that came back", share([...inOpen].filter((t) => inPast.has(t)).length, inOpen.size)],
    ] as [string, string | number][],
    byProject: projects.map((p) => { const own = fundraisers.filter((f) => f.projectId === p.id); return { project: p, clubs: new Set(history.filter((h) => links(h.fields.Project).includes(p.id)).flatMap((h) => links(h.fields.Team))).size, live: own.filter((f) => f.status === "published").length, money: moneyFor(own.flatMap((f) => f.payments), own.flatMap((f) => f.costs)) }; }),
  };
}

/** Phase 1 clubs that told us they raised more than has arrived. Compares their word with verified donations. */
export async function outstanding() {
  const [history, pages, donations, clubs, projects, own] = await Promise.all([read("Teams History"), read("Team Fundraisers"), read("Donations"), read("Teams History").then((all) => clubsNamed(all.filter((h) => num(h.fields["Reported Cents"])).flatMap((h) => links(h.fields.Team)))), allProjects(), prisma.clubFundraiser.findMany({ where: { airtableId: { not: null } }, select: { airtableId: true } })]);
  const events = await prisma.clubEvent.findMany({ where: { kind: { in: ["money_arrived", "money_undone"] } }, orderBy: { at: "asc" } });
  const phase2 = new Set(own.map((f) => f.airtableId));
  return history.flatMap((h) => {
    const reported = num(h.fields["Reported Cents"]);
    if (!reported) return [];
    const mine = new Set(pages.filter((p) => !phase2.has(p.id) && links(p.fields["Teams History"]).includes(h.id)).map((p) => p.id));
    const received = Math.round(donations.filter((d) => str(d.fields.Status) === "Verified" && !str(d.fields["Refunded At"]) && links(d.fields["Linked Team Project"]).some((id) => mine.has(id))).reduce((n, d) => n + num(d.fields.Value) * 100, 0));
    const teamId = links(h.fields.Team)[0];
    // Staff already saw this money arrive.
    if (events.filter((e) => e.teamId === teamId && e.projectId === links(h.fields.Project)[0]).pop()?.kind === "money_arrived") return [];
    return reported > received ? [{ id: h.id, teamId, club: clubs.find((c) => c.id === teamId)?.name ?? "A club", project: projects.find((p) => p.id === links(h.fields.Project)[0])?.name ?? "", reported, received, submitted: str(h.fields["Funds Submitted"]) }] : [];
  }).sort((a, b) => b.reported - b.received - (a.reported - a.received));
}
