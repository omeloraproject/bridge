import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { getHoursRequests } from "@/lib/hoursCache";
import type { HoursStatus } from "@/lib/airtable";
import { fetchWaitingHours } from "@/lib/airtable/hours";
import { currentDirector } from "@/lib/directorAuth";
import { canReviewHoursAssignment } from "@/lib/reviewAssignee";

export const dynamic = "force-dynamic";

/** GET /api/hours?status=Submitted|Approved|Rejected|All */
export async function GET(request: NextRequest) {
  const session = await auth();
  const user = session?.user;
  if (!user?.email && !user?.personId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const statusParam = request.nextUrl.searchParams.get("status") || "All";
  const status =
    statusParam === "All" || statusParam === "all"
      ? "All"
      : (statusParam as HoursStatus);

  try {
    const [reviewer, rows] = await Promise.all([
      currentDirector(),
      status === "Submitted" ? fetchWaitingHours() : getHoursRequests(status),
    ]);
    if (!reviewer) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const hours = rows.filter((row) =>
      row.status !== "Draft" && canReviewHoursAssignment(row.assigneeIds, reviewer)
    );
    return NextResponse.json({ hours, count: hours.length });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[hours] Unable to load review queue:", message);
    return NextResponse.json({ error: "Unable to load hours requests" }, { status: 500 });
  }
}
