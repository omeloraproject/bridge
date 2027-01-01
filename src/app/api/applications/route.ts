import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { fetchInboxApplications, fetchReviewedApplications } from "@/lib/airtable/applications";
import { fetchDirectors } from "@/lib/airtable/people";
import { currentDirector } from "@/lib/directorAuth";
import { canReviewApplication } from "@/lib/reviewAssignee";
import { peopleNames } from "@/lib/recentPerson";
import { volunteerDirectorsOrNone, withDirector } from "@/lib/volunteerDirector";

export const dynamic = "force-dynamic";

/**
 * GET /api/applications?status=Submitted|Accepted|Rejected|All
 * Applications assigned to the signed-in director, or everyone's for the Executive Director, with who each is assigned to. Past ones come 100 at a time: send `next` back
 * as `after` to get more.
 */
export async function GET(request: NextRequest) {
  if (!(await auth())?.user?.personId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const status = request.nextUrl.searchParams.get("status") || "All";

  try {
    const who = currentDirector();
    const inbox = status === "Submitted" ? fetchInboxApplications() : null;
    // If both fail, only the first is reported. Mark the other as handled so it can't stop the server.
    inbox?.catch(() => {});
    const [reviewer, volunteers] = await Promise.all([who, volunteerDirectorsOrNone()]);
    if (!reviewer) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const { rows, next } = inbox
      ? { rows: withDirector(await inbox, volunteers), next: null }
      : await fetchReviewedApplications(reviewer, status, request.nextUrl.searchParams.get("after"));
    const applications = rows.filter((application) => canReviewApplication(application.assigneeIds, reviewer));
    // If the list of directors can't load, the applications still do. They just can't be assigned here until it does.
    const [assignees, directors] = reviewer.seesAll ? await Promise.all([peopleNames(applications.flatMap((application) => application.assigneeIds)), fetchDirectors().catch(() => [])]) : [];
    return NextResponse.json({ applications, count: applications.length, next, assignees, directors, ...(reviewer.seesAll ? { volunteerDirectors: volunteers } : {}) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
