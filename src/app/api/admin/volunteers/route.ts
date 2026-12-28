import { NextResponse } from "next/server";
import { fetchHoursHistory, type HoursRequest } from "@/lib/airtable/hours";
import { fetchPeopleDirectory } from "@/lib/airtable/people";
import { currentDirector } from "@/lib/directorAuth";

export const dynamic = "force-dynamic";
/** One shared sorter. Making one for each comparison is slow with thousands of names. */
const byName = new Intl.Collator();
function sixMonthsAgo() {
  const date = new Date();
  date.setUTCMonth(date.getUTCMonth() - 6);
  return date.toISOString().slice(0, 10);
}
export async function GET() {
  try {
    const [director, people, hours] = await Promise.all([currentDirector({ admin: true }), fetchPeopleDirectory(), fetchHoursHistory()]);
    if (!director) return NextResponse.json({ error: "Director access required" }, { status: 403 });
    const hoursByPerson = new Map<string, HoursRequest[]>();
    for (const row of hours) for (const id of new Set(row.personIds)) {
      const rows = hoursByPerson.get(id);
      if (rows) rows.push(row); else hoursByPerson.set(id, [row]);
    }
    const cutoff = sixMonthsAgo();
    const memberRows = people.map(person => {
      const rows = hoursByPerson.get(person.id) ?? [];
      const approved = rows.filter(h => h.status === "Approved");
      const active = approved.some(h => (h.endDate || h.date || h.submittedAt).slice(0, 10) >= cutoff);
      return {
        id: person.id, name: [person.fields["First Name"], person.fields["Last Name"]].filter(Boolean).join(" ") || "Unnamed member",
        role: person.role || "Member", status: person.fields.Status || "", country: person.fields.Country || "", active,
        approvedHours: approved.reduce((sum, h) => sum + (h.hoursRequested || 0), 0), pending: rows.filter(h => h.status === "Submitted").length,
        hours: rows.map(h => ({ id: h.id, activity: h.activityName, hours: h.hoursRequested, status: h.status, date: h.endDate || h.date || h.submittedAt })),
      };
    });
    return NextResponse.json({
      generatedAt: new Date().toISOString(), cutoff,
      metrics: {
        totalVolunteers: memberRows.length,
        activeVolunteers: memberRows.filter(m => m.active).length,
        approvedHours: memberRows.reduce((sum, m) => sum + m.approvedHours, 0),
      },
      members: memberRows.sort((a, b) => byName.compare(a.name, b.name)),
    });
  } catch { return NextResponse.json({ error: "Unable to load volunteer data." }, { status: 503 }); }
}
