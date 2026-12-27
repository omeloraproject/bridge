import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { fetchPersonWork, summarizePersonHours } from "@/lib/airtable";
import { currentDirector } from "@/lib/directorAuth";
import { getPendingReviewCounts } from "@/lib/pendingReview";
import { isLeaderRole } from "@/lib/roles";

export const dynamic = "force-dynamic";

/** GET /api/dashboard: what's waiting for a director, or a volunteer's hours and activities. */
export async function GET() {
  const started = Date.now();
  const user = (await auth())?.user;
  const personId = user?.personId || "";
  if (!personId) return NextResponse.json({ error: "Sign in is required" }, { status: 401 });
  const send = (body: object) => NextResponse.json(body, { headers: { "Server-Timing": `total;dur=${Date.now() - started}` } });

  try {
    const pending = isLeaderRole(user?.role) ? await getPendingReviewCounts(currentDirector()) : null;
    if (pending) return send({ leader: true, pending });
    const { claimed, hours } = await fetchPersonWork(personId);
    return send({ leader: false, hoursSummary: summarizePersonHours(hours), activities: claimed });
  } catch (error) {
    console.error("[api/dashboard]", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Unable to load your dashboard" }, { status: 500 });
  }
}
