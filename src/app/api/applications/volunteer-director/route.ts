import { after, NextRequest, NextResponse } from "next/server";
import { getPersonByEmailDirect } from "@/lib/airtable/people";
import { currentDirector } from "@/lib/directorAuth";
import { isLeaderRole } from "@/lib/roles";
import { emailsIn } from "@/lib/volunteerShare";
import { assignNewApplications, chooseVolunteerDirectors } from "@/lib/volunteerDirector";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** POST /api/applications/volunteer-director. The Executive Director chooses who new volunteer applications go to. Several emails share them in turn. An empty `email` stops assigning them. */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { email?: unknown } | null, emails = typeof body?.email === "string" ? emailsIn(body.email) : null;
  try {
    const who = await currentDirector({ fresh: true });
    if (!who?.seesAll) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (!emails || emails.length > 10 || emails.some((email) => email.length > 200 || !/^\S+@\S+\.\S+$/.test(email))) return NextResponse.json({ error: "Enter a valid email address. If there's more than one, separate them with commas." }, { status: 400 });
    const people = await Promise.all(emails.map(getPersonByEmailDirect)), which = (i: number) => (emails.length > 1 ? emails[i] : null);
    const missing = people.findIndex((person) => !person), notYet = people.findIndex((person) => person && !isLeaderRole(person.role));
    if (missing >= 0) return NextResponse.json({ error: `We couldn't find anyone with ${which(missing) ? `the email address ${which(missing)}` : "that email address"}. Please use the one they applied with.` }, { status: 404 });
    if (notYet >= 0) return NextResponse.json({ error: `${which(notYet) ?? "That person"} isn't a director yet. Update their role in Airtable, then try again.` }, { status: 400 });
    await chooseVolunteerDirectors([...new Set(people.flatMap((person) => person?.id ?? []))], who.email!);
    // There may be hundreds waiting, so they're saved after the page has its answer.
    if (people.length) after(() => assignNewApplications().catch((error) => console.error("[applications/volunteer-director] assigning", error)));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[applications/volunteer-director]", error);
    return NextResponse.json({ error: "We couldn't save your Volunteer Director. Please try again." }, { status: 500 });
  }
}
