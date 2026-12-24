import "server-only";
import { shortDate } from "@/lib/clubs/domain";
import { allProjects, today } from "@/lib/clubs/records";
import { getPendingReviewCounts } from "@/lib/pendingReview";
import { prisma } from "@/lib/prisma";
import { DEPARTMENT_HOME, PERMISSION_INFO, type Department, type Permission } from "./permissions";

export type Line = { name: string; href: string; text: string; side: string };
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const waiting = (n: number) => (n ? `${n} waiting` : "All caught up");

type Summary = (email: string) => Promise<{ text: string; side: string }>;
/** Counts only. Names, money and club details stay in their own departments. */
const SUMMARIES: Partial<Record<Department, Summary>> = {
  async marketing() {
    const [drafts, next, ready] = await Promise.all([
      prisma.marketingPost.count({ where: { status: "draft" } }),
      prisma.marketingPost.findFirst({ where: { status: "approved", plannedOn: { gte: today() } }, orderBy: { plannedOn: "asc" }, select: { plannedOn: true } }),
      prisma.marketingPost.count({ where: { status: "approved", plannedOn: { lte: today() } } }),
    ]);
    return { text: `${count(drafts, "draft")}. ${next ? `Next post ${shortDate(next.plannedOn!)}.` : "Nothing scheduled."}`, side: ready ? `${ready} ready to post` : "" };
  },
  async volunteers(email) {
    const n = await getPendingReviewCounts({ email });
    return { text: `${count(n.applications, "application")} and ${count(n.hours, "request for hours", "requests for hours")} for you to review. ${count(n.activitiesInProgress, "activity", "activities")} open.`, side: waiting(n.applications + n.hours) };
  },
  async fundraising() {
    const [clubs, review, live] = await Promise.all([prisma.clubRegistration.count({ where: { status: "pending" } }), prisma.clubFundraiser.count({ where: { status: "in_review" } }), prisma.clubFundraiser.count({ where: { status: "published" } })]);
    return { text: `${count(clubs, "new club")} and ${count(review, "fundraiser")} to review. ${count(live, "fundraiser")} live.`, side: waiting(clubs + review) };
  },
  async projects() {
    const all = await allProjects(), open = all.filter((p) => p.open).length;
    return { text: `${count(open, "project")} open to clubs. ${count(all.filter((p) => p.status === "Completed").length, "project")} finished.`, side: "" };
  },
};
/** One line per department this person has, and nothing about the others. One that fails says so without hiding the rest. */
export async function overview(email: string, permissions: Permission[]): Promise<Line[]> {
  const mine = (Object.keys(SUMMARIES) as Department[]).filter((d) => permissions.includes(d) && (d !== "fundraising" || process.env.CLUBS_ENABLED === "1"));
  return Promise.all(mine.map(async (d) => {
    const found = await SUMMARIES[d]!(email).catch((e) => { console.error(`[team] ${d}`, e); return { text: "We couldn't load this just now.", side: "" }; });
    return { name: PERMISSION_INFO[d].name, href: DEPARTMENT_HOME[d], ...found };
  }));
}
