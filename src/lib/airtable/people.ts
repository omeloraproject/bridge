import { asStringArray, escapeFormulaString, getRecord, listAllRecords, snapshotRecords, updateRecord } from "./client";

export interface PersonFields {
  Email?: string;
  "First Name"?: string;
  "Last Name"?: string;
  Discord?: string;
  Birthday?: string;
  Gender?: string;
  State?: string;
  Country?: string;
  Status?: string;
  Phone?: string;
  Joined?: string;
  Languages?: string[];
  Notes?: string;
  "Latest Role"?: string[];
  "All Roles"?: string[];
  "Latest Position"?: (string | null)[];
  "Total Stints"?: number;
  "Closed Stints"?: number;
  "Linked History"?: string[];
  "Linked Applications"?: string[];
  "Linked Assigned Hours"?: string[];
  "Linked Assigned Applications"?: string[];
  "Linked Reviewed Hours"?: string[];
  "Linked Reviewed Applications"?: string[];
  "Linked Application (from Linked History)"?: string[];
  "Linked Hours"?: string[];
  "Linked Activity Sign Ups"?: string[];
  /** Reverse links, named as they appear on People in Airtable. */
  Claims?: string[];
  "Linked Contributions"?: string[];
  "Linked Submissions"?: string[];
}

export interface Person {
  id: string;
  createdTime: string;
  fields: PersonFields;
  role: string | null;
  firstName: string | null;
}

export interface PersonProfileUpdate {
  discord?: string | null;
  birthday?: string | null;
  gender?: string | null;
  state?: string | null;
  country?: string | null;
}

export const TEAM_LEADER = "Team Leader";

/** False for someone who is only here because they lead a club. They never applied to volunteer. */
export function isVolunteer(person: Person): boolean {
  const roles = [...asStringArray(person.fields["Latest Role"]), ...asStringArray(person.fields["All Roles"])];
  return !roles.length || roles.some((role) => role !== TEAM_LEADER);
}

export function mapPersonRecord(record: { id: string; createdTime: string; fields: PersonFields }): Person {
  const latestRole = record.fields["Latest Role"];
  const latest = Array.isArray(latestRole)
    ? latestRole.find((item) => typeof item === "string" && item.trim()) ?? null
    : null;
  // Leading a club says nothing about volunteering. Fall back to the least access, never to an older role.
  const role = latest === TEAM_LEADER ? "Volunteer" : latest;
  return {
    id: record.id,
    createdTime: record.createdTime,
    fields: record.fields,
    role,
    firstName: record.fields["First Name"]?.trim() || null,
  };
}

export function getPersonTemplateName(person: Person): string {
  return person.firstName?.trim() || person.fields["First Name"]?.trim() || "";
}

export async function fetchAllPeople(): Promise<Person[]> {
  return (await listAllRecords<PersonFields>("People")).map(mapPersonRecord);
}

/** Everyone, with only what the volunteer list shows. The whole table is over 3,000 rows and 34 requests. */
export async function fetchPeopleDirectory(): Promise<Person[]> {
  return (await snapshotRecords<PersonFields>("People", ["First Name", "Last Name", "Latest Role", "Status", "Country"], 10 * 60)).map(mapPersonRecord);
}

export async function getPersonByEmailDirect(email: string): Promise<Person | null> {
  const trimmed = email.trim();
  if (!trimmed) return null;
  const records = await listAllRecords<PersonFields>("People", {
    filterByFormula: `LOWER({Email})=LOWER('${escapeFormulaString(trimmed)}')`,
  });
  return records[0] ? mapPersonRecord(records[0]) : null;
}

export async function updatePersonProfile(id: string, update: PersonProfileUpdate): Promise<Person> {
  const fields: Record<string, unknown> = {};
  if (update.discord !== undefined) fields.Discord = update.discord;
  if (update.birthday !== undefined) fields.Birthday = update.birthday;
  if (update.gender !== undefined) fields.Gender = update.gender;
  if (update.state !== undefined) fields.State = update.state;
  if (update.country !== undefined) fields.Country = update.country;
  const record = await updateRecord("People", id, fields);
  return mapPersonRecord({ id: record.id, createdTime: "", fields: record.fields as PersonFields });
}

export async function getPersonById(id: string): Promise<Person | null> {
  const record = await getRecord<PersonFields>("People", id);
  return record ? mapPersonRecord(record) : null;
}

export function personLinkedIds(person: Person | null | undefined, field: keyof PersonFields): string[] {
  return asStringArray(person?.fields[field]);
}
