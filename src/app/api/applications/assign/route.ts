import { NextRequest, NextResponse } from "next/server";
import { assignApplications, fetchApplicationsById } from "@/lib/airtable/applications";
import { fetchDirectors } from "@/lib/airtable/people";
import { currentDirector } from "@/lib/directorAuth";

export const dynamic = "force-dynamic";
const MOST = 50;

/** POST /api/applications/assign. The Executive Director chooses who reviews one or more applications. An empty `personId` leaves them with no one. */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { applicationIds?: unknown; personId?: unknown } | null, personId = body?.personId;
  const ids = Array.isArray(body?.applicationIds) ? [...new Set(body.applicationIds)] : [];
  try {
    const [who, directors] = await Promise.all([currentDirector({ fresh: true }), fetchDirectors()]);
    if (!who?.seesAll) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (!ids.length || ids.length > MOST || !ids.every((id): id is string => typeof id === "string" && /^rec[a-zA-Z0-9]+$/.test(id)) || typeof personId !== "string" || (personId && !directors.some((d) => d.id === personId))) return NextResponse.json({ error: "Select an application and a director." }, { status: 400 });
    const found = await fetchApplicationsById(ids);
    if (found.length !== ids.length) return NextResponse.json({ error: ids.length === 1 ? "We couldn't find that application." : "We couldn't find some of those applications. Please refresh the page." }, { status: 404 });
    if (found.some((application) => application.status !== "Submitted")) return NextResponse.json({ error: `${ids.length === 1 ? "This application has" : "Some of these applications have"} already been reviewed. Please refresh the page.` }, { status: 409 });
    await assignApplications(ids, personId || null);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[applications/assign]", error);
    return NextResponse.json({ error: `We couldn't assign ${ids.length === 1 ? "this application" : "these applications"}. Please try again.` }, { status: 500 });
  }
}
