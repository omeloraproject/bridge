import { after, NextRequest, NextResponse } from "next/server";
import { getPersonByEmailDirect } from "@/lib/airtable/people";
import { currentDirector } from "@/lib/directorAuth";
import { isLeaderRole } from "@/lib/roles";
import { assignNewApplications, chooseVolunteerDirector } from "@/lib/volunteerDirector";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** POST /api/applications/volunteer-director. The Executive Director chooses who new volunteer applications go to. An empty `email` stops assigning them. */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { email?: unknown } | null, email = typeof body?.email === "string" ? body.email.trim() : null;
  try {
    const who = await currentDirector({ fresh: true });
    if (!who?.seesAll) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (email === null || email.length > 200 || (email && !/^\S+@\S+\.\S+$/.test(email))) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    const person = email ? await getPersonByEmailDirect(email) : null;
    if (email && !person) return NextResponse.json({ error: "We couldn't find anyone with that email address. Please use the one they applied with." }, { status: 404 });
    if (person && !isLeaderRole(person.role)) return NextResponse.json({ error: "That person isn't a director yet. Update their role in Airtable, then try again." }, { status: 400 });
    await chooseVolunteerDirector(person?.id ?? null, who.email!);
    // There may be hundreds waiting, so they're saved after the page has its answer.
    if (person) after(() => assignNewApplications().catch((error) => console.error("[applications/volunteer-director] assigning", error)));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[applications/volunteer-director]", error);
    return NextResponse.json({ error: "We couldn't save your Volunteer Director. Please try again." }, { status: 500 });
  }
}
