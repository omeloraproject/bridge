import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { fetchInboxApplications, fetchReviewedApplications } from "@/lib/airtable/applications";
import { currentDirector } from "@/lib/directorAuth";
import { isAssignedToReviewer } from "@/lib/reviewAssignee";

export const dynamic = "force-dynamic";

/**
 * GET /api/applications?status=Submitted|Accepted|Rejected|All
 * Applications assigned to the signed-in director. Past ones come 100 at a time: send `next` back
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
    const reviewer = await who;
    if (!reviewer) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const { rows, next } = inbox
      ? { rows: await inbox, next: null }
      : await fetchReviewedApplications(reviewer, status, request.nextUrl.searchParams.get("after"));
    const applications = rows.filter((application) => isAssignedToReviewer(application.assigneeIds, reviewer));
    return NextResponse.json({ applications, count: applications.length, next });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
