import "server-only";
import { cachedRecords, getRecord, listAllRecords, recordIdOrFormula, snapshotRecords, type AirtableRecord } from "@/lib/airtable/client";

/** The Airtable tables clubs need, read in one place. Field names match the live base. */
export type Fields = Record<string, unknown>;
export type Row = AirtableRecord<Fields>;
export const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
export const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
export const links = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
export const isRecordId = (v: unknown): v is string => typeof v === "string" && /^rec[a-zA-Z0-9]{14}$/.test(v);
/** Today in New York, the way Airtable stores dates. */
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());

const NEEDED = {
  Projects: ["Project Name", "Slug", "Status", "Summary", "Project Summary", "Fundraising Goal", "Club Target", "Campaign Start", "Campaign End", "Registration Open", "Thumbnail", "Booking URL", "Group Chat URL"],
  Teams: ["Team Name", "Status", "City", "State", "Location", "Notes", "Reported Raised", "Next Action", "Next Action Date", "Club Instagram"],
  Captains: ["Name", "Email", "Identity Key"],
  "Captains History": ["Key", "Captain", "Team", "Participation", "Start Date", "End Date", "Access Status", "Evidence"],
  Advisors: ["Name", "Email"],
  "Advisors History": ["Advisor", "Team", "Start Date", "End Date", "Verification"],
  "Teams History": ["Key", "Team", "Project", "Stage", "Registered Date", "Reported Cents", "Goal Cents", "Funds Submitted", "Cancelled", "Fundraiser Idea", "Meeting Completed", "Event Date"],
  "Team Fundraisers": ["Name", "Slug", "Linked Team", "Linked Project", "Teams History", "Fundraising Goal", "Givebutter Code", "Givebutter Campaign ID", "Money Collected", "Money Spent", "Results Sent", "Payment Reported", "Collected Online", "Kept Online", "Fundraiser Date", "People Who Came"],
  Fundraisers: ["Fundraiser Name", "Bridge Event", "Bridge Last Saved", "Status", "Start Date", "End Date", "Location", "Projects", "Clubs", "Team Fundraisers", "Goal", "Money Raised", "Money Spent", "Other Money", "Other Costs", "Money Status", "People Who Came"],
  Recruitments: ["Key", "Project", "Team", "Club Name", "Club Location", "Liaison Term", "Distribution Date"],
  "Team Chats": ["Name", "Region", "School Year", "Link", "Notes"],
  Liaisons: ["Name", "Email"],
  "Liaisons History": ["Liaison", "Division", "District", "End Date"],
  Donations: ["Value", "Status", "Donation Date", "Refunded At", "Linked Project", "Linked Team Project", "Givebutter Transaction ID"],
} satisfies Record<string, string[]>;

/** At most a minute old, and refreshed at once after Bridge changes the table. */
export const read = (table: keyof typeof NEEDED) => cachedRecords<Fields>(table, undefined, NEEDED[table]);
/** Straight from Airtable. For anything that decides access or is about to be changed. */
export const readFresh = (table: keyof typeof NEEDED) => listAllRecords<Fields>(table, { fields: NEEDED[table] });

export type Project = {
  id: string; name: string; slug: string; summary: string; story: string; status: string; open: boolean; start: string; end: string;
  goal: number; clubTarget: number; imageUrl: string | null; bookingUrl: string; chatUrl: string;
};
function toProject(row: Row): Project {
  const f = row.fields;
  const photo = (f.Thumbnail as { url: string; thumbnails?: { large?: { url: string } } }[] | undefined)?.[0];
  return {
    id: row.id, name: str(f["Project Name"]), slug: str(f.Slug), summary: str(f.Summary), story: str(f["Project Summary"]), status: str(f.Status),
    open: f["Registration Open"] === true && str(f.Status) !== "Completed", start: str(f["Campaign Start"]), end: str(f["Campaign End"]),
    goal: num(f["Fundraising Goal"]), clubTarget: num(f["Club Target"]), imageUrl: photo?.thumbnails?.large?.url ?? photo?.url ?? null,
    chatUrl: /^https:\/\//.test(str(f["Group Chat URL"])) ? str(f["Group Chat URL"]) : "",
    bookingUrl: /^https:\/\//.test(str(f["Booking URL"])) ? str(f["Booking URL"]) : "",
  };
}
export const allProjects = async () => (await read("Projects")).map(toProject);
/** The one with a club target first, because that's the season everything counts toward. Airtable's own order isn't fixed. */
export const openProjects = async () => (await allProjects()).filter((p) => p.open).sort((a, b) => b.clubTarget - a.clubTarget);
/** By slug or record ID. */
export const findProject = async (key: string) => (await allProjects()).find((p) => p.id === key || (!!p.slug && p.slug === key)) ?? null;

export type Club = { id: string; name: string; location: string; /** Without the @. */ instagram: string };
export const HIDDEN_TEAM = ["Rejected", "Archived"];
const toClub = (row: Row): Club => ({ id: row.id, name: str(row.fields["Team Name"]) || "Club", location: [str(row.fields.City), str(row.fields.State)].filter(Boolean).join(", ") || str(row.fields.Location), instagram: str(row.fields["Club Instagram"]).replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, "").replace(/^@|\/.*$|\?.*$/g, "") });
/** Hundreds of clubs take Airtable seconds to list, so this never waits for a newer copy. A club added a moment ago can be missing, and `clubsNamed` always has it. */
export const allClubs = async () => (await snapshotRecords<Fields>("Teams", NEEDED.Teams)).filter((t) => str(t.fields["Team Name"]) && !HIDDEN_TEAM.includes(str(t.fields.Status))).map(toClub);
/** Only these clubs. There are hundreds in Airtable and pages show a few, so this is much quicker than reading them all. */
export async function teamRows(ids: string[]): Promise<Row[]> {
  const unique = [...new Set(ids)].sort(), parts = Array.from({ length: Math.ceil(unique.length / 50) }, (_, i) => unique.slice(i * 50, i * 50 + 50));
  return (await Promise.all(parts.map((part) => cachedRecords<Fields>("Teams", recordIdOrFormula(part), NEEDED.Teams)))).flat();
}
export const clubsNamed = async (ids: string[]) => (await teamRows(ids)).filter((t) => str(t.fields["Team Name"]) && !HIDDEN_TEAM.includes(str(t.fields.Status))).map(toClub);
export async function getClub(id: string): Promise<Club | null> {
  if (!isRecordId(id)) return null;
  const known = (await teamRows([id])).find((t) => t.id === id) ?? (await getRecord<Fields>("Teams", id));
  return known && !HIDDEN_TEAM.includes(str(known.fields.Status)) ? toClub(known) : null;
}

/** The club behind a liaison's or staff's invite link, or null if the link isn't real. The code is a Recruitments ID without "rec". */
export async function clubFromInvite(code: unknown) {
  if (typeof code !== "string" || !/^[a-zA-Z0-9]{14}$/.test(code)) return null;
  // For a record that doesn't exist, Airtable answers 403 with this message instead of 404.
  const row = await getRecord<Fields>("Recruitments", "rec" + code).catch((e) => { if (/MODEL_NOT_FOUND/.test(String(e))) return null; throw e; });
  if (!row || str(row.fields.Key).startsWith("application:")) return null;
  const [projectId, teamId] = [links(row.fields.Project), links(row.fields.Team)].map((l) => (l.length === 1 ? l[0] : ""));
  const club = projectId && teamId ? await getClub(teamId) : null;
  return club && { code, recruitmentId: row.id, projectId, club, liaisonTerms: links(row.fields["Liaison Term"]) };
}

/** Public pages a club had before it planned fundraisers here. `own` is the Airtable rows Bridge made. */
export async function olderPagesOf(teamId: string, own: (string | null)[]) {
  return (await read("Team Fundraisers")).filter((r) => links(r.fields["Linked Team"]).includes(teamId) && str(r.fields.Slug) && str(r.fields["Givebutter Code"]) && !own.includes(r.id))
    .map((r) => ({ id: r.id, name: str(r.fields.Name), slug: str(r.fields.Slug) }));
}

/** A club's projects, past and present. */
export async function participationsOf(teamId: string) {
  const [rows, projects] = await Promise.all([read("Teams History"), allProjects()]);
  return rows.filter((r) => links(r.fields.Team).includes(teamId)).flatMap((r) => {
    const project = projects.find((p) => p.id === links(r.fields.Project)[0]);
    return project ? [{ id: r.id, project, joined: str(r.fields["Registered Date"]), reportedCents: num(r.fields["Reported Cents"]) }] : [];
  }).sort((a, b) => b.joined.localeCompare(a.joined));
}
