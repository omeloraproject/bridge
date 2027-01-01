import "server-only";
import { fetchAllActivities } from "@/lib/airtable/activities";
import { asStringArray, cachedRecords, invalidateTable, listRecordsByIds, updateRecord } from "@/lib/airtable/client";
import { getPersonById } from "@/lib/airtable/people";
import { canCancel, ClaimError } from "@/lib/claimService";
import { canEndRole, isLeaderRole, roleNow } from "@/lib/roles";

type HistoryFields = { Role?: string; Position?: string; "Start Date"?: string; "End Date"?: string };
type SignUpFields = { "Linked Person"?: string[]; "Linked Activity"?: string[]; Status?: string };
type Viewer = { personId: string; role: string | null };

export type VolunteerRole = { id: string; role: string; position: string; start: string | null; end: string | null; director: boolean; canEnd: boolean };
export type VolunteerRecord = { role: string; status: string; roles: VolunteerRole[]; signUps: { id: string; activity: string; canCancel: boolean }[] };

async function historyOf(personId: string) {
  const person = await getPersonById(personId);
  if (!person) throw new ClaimError("We couldn't find this volunteer.", 404);
  return listRecordsByIds<HistoryFields>("People History", asStringArray(person.fields["Linked History"]));
}

/** Someone's roles, newest first, and the activities they're signed up for. */
export async function volunteerRecord(personId: string, viewer: Viewer): Promise<VolunteerRecord> {
  const [history, signUps, activities] = await Promise.all([historyOf(personId), cachedRecords<SignUpFields>("Sign Ups"), fetchAllActivities()]);
  const names = new Map(activities.map((a) => [a.id, a.name]));
  const roles = history.map(({ id, fields }) => {
    const role = fields.Role?.trim() || "Volunteer", end = fields["End Date"] ?? null;
    return { id, role, position: fields.Position?.trim() || "", start: fields["Start Date"] ?? null, end, director: isLeaderRole(role), canEnd: canEndRole(viewer, { personId, role, ended: !!end }) };
  }).sort((a, b) => (b.start ?? "").localeCompare(a.start ?? ""));
  return {
    // Worked out here, because Airtable takes a moment to update its own summary after a change.
    role: roleNow(roles[0]?.role ?? null, roles.filter((r) => r.start && !r.end).map((r) => r.role)) ?? "Member",
    status: !roles.length ? "Pending" : roles.some((r) => !r.end) ? "Active" : "Inactive",
    roles,
    signUps: signUps.filter((s) => asStringArray(s.fields["Linked Person"]).includes(personId) && !["Cancelled", "Completed"].includes(s.fields.Status ?? "")).map((s) => ({
      id: s.id, activity: names.get(asStringArray(s.fields["Linked Activity"])[0] ?? "") || "Unnamed activity", canCancel: canCancel(s.fields.Status ?? ""),
    })),
  };
}

/** Adds today as the end date. The entry stays in their history. */
export async function endRole(personId: string, entryId: string, viewer: Viewer): Promise<void> {
  const entry = (await historyOf(personId)).find((h) => h.id === entryId);
  if (!entry) throw new ClaimError("We couldn't find this role.", 404);
  if (entry.fields["End Date"]) throw new ClaimError("This role has already ended.");
  if (!canEndRole(viewer, { personId, role: entry.fields.Role?.trim() || "Volunteer", ended: false })) throw new ClaimError("Only an Executive Director can end another director's role, and no one can end their own.", 403);
  await updateRecord("People History", entryId, { "End Date": new Date().toISOString().slice(0, 10) });
  invalidateTable("People");
}
