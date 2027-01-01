import { cachedRecords, escapeFormulaString, getRecord, asStringArray, createRecord, formatTrack, listAllRecords, listPage, recordIdOrFormula, updateRecord, updateRecords } from "./client";
import { withNewOptions } from "./selectOptions";
import { mapPersonRecord, type Person, type PersonFields } from "./people";

// ——— Applications ———

export type ApplicationStatus = "Submitted" | "Accepted" | "Rejected" | string;

export interface ApplicationFields {
  "First Name"?: string;
  "Last Name"?: string;
  Email?: string;
  Track?: string[];
  Status?: string;
  Role?: string;
  Birthday?: string;
  "Applicant Age"?: number;
  School?: string;
  State?: string;
  Country?: string;
  Languages?: string[];
  Discovery?: string;
  "Interest Statement"?: string;
  Comments?: string;
  /** Airtable numbers applications as they arrive. */
  "Application ID"?: number;
  "Application Date"?: string;
  "Review Date"?: string;
  "Review Notes"?: string;
  "Review Note"?: string;
  "Review Rating"?: string;
  "Rejection Reason"?: string;
  "Onboarding Details"?: string;
  /** The People History stint made when it was accepted. */
  "Linked History"?: string[];
  Assignee?: string[];
  Reviewer?: string[];
}

export interface Application {
  id: string;
  createdTime: string;
  fields: ApplicationFields;
  firstName: string;
  lastName: string;
  name: string;
  email: string;
  track: string;
  tracks: string[];
  status: ApplicationStatus;
  role: string;
  birthday: string | null;
  age: number | null;
  school: string | null;
  state: string | null;
  country: string | null;
  languages: string[];
  discovery: string | null;
  interestStatement: string | null;
  comments: string | null;
  assigneeIds: string[];
  /** The day it was submitted. */
  appliedOn: string;
}

/** The day it was submitted. Imported applications have it as 4/26/2026 14:39:36, and their own record was made later. */
function submittedOn(written: string | undefined, created: string): string {
  const [, year, month, day] = /^(\d{4})-(\d{2})-(\d{2})/.exec(written ?? "") ?? [];
  if (year) return `${year}-${month}-${day}`;
  const [, m, d, y] = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(written ?? "") ?? [];
  return y ? `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}` : created.slice(0, 10);
}

export function mapApplicationRecord(record: {
  id: string;
  createdTime: string;
  fields: ApplicationFields;
}): Application {
  const firstName = record.fields["First Name"]?.trim() ?? "";
  const lastName = record.fields["Last Name"]?.trim() ?? "";
  const tracks = asStringArray(record.fields.Track);
  const commentsRaw = record.fields.Comments?.trim() ?? "";
  const comments =
    !commentsRaw || /^none$/i.test(commentsRaw) ? null : commentsRaw;

  return {
    id: record.id,
    createdTime: record.createdTime,
    fields: record.fields,
    firstName,
    lastName,
    name: [firstName, lastName].filter(Boolean).join(" "),
    email: record.fields.Email?.trim() ?? "",
    track: formatTrack(tracks),
    tracks,
    status: (record.fields.Status?.trim() as ApplicationStatus) || "Submitted",
    role: record.fields.Role?.trim() || "Volunteer",
    birthday: record.fields.Birthday?.trim() || null,
    age:
      typeof record.fields["Applicant Age"] === "number"
        ? record.fields["Applicant Age"]
        : null,
    school: record.fields.School?.trim() || null,
    state: record.fields.State?.trim() || null,
    country: record.fields.Country?.trim() || null,
    languages: asStringArray(record.fields.Languages),
    discovery: record.fields.Discovery?.trim() || null,
    interestStatement: record.fields["Interest Statement"]?.trim() || null,
    comments,
    assigneeIds: asStringArray(record.fields.Assignee),
    appliedOn: submittedOn(record.fields["Application Date"]?.trim(), record.createdTime),
  };
}

export async function fetchAllApplications(): Promise<Application[]> {
  const records = await listAllRecords<ApplicationFields>("Applications");
  return records.map(mapApplicationRecord);
}

/** A blank Status counts as Submitted, matching mapApplicationRecord. */
const INBOX_FORMULA = "OR({Status}='Submitted', {Status}='')";

/** Applications still waiting for a decision, from the shared cache. */
export async function fetchInboxApplications(): Promise<Application[]> {
  const records = await cachedRecords<ApplicationFields>("Applications", INBOX_FORMULA);
  return records.map(mapApplicationRecord);
}

/** Decided applications with one status, loaded only when a director asks. */
export async function fetchApplicationsByStatus(status: string): Promise<Application[]> {
  const records = await listAllRecords<ApplicationFields>("Applications", {
    filterByFormula: `{Status}='${escapeFormulaString(status)}'`,
  });
  return records.map(mapApplicationRecord);
}

/**
 * One page of the applications a director can see: their own, or everyone's for the Executive Director. Airtable does the picking, because there are
 * thousands in all. In a formula a linked person reads as their email. The ID is there in case that changes.
 */
export async function fetchReviewedApplications(
  reviewer: { email?: string | null; personId?: string | null; seesAll?: boolean }, status: string, after: string | null
): Promise<{ rows: Application[]; next: string | null }> {
  const assignee = "ARRAYJOIN({Assignee})";
  const mine = [
    reviewer.email ? `FIND('${escapeFormulaString(reviewer.email.toLowerCase())}', LOWER(${assignee}))` : "",
    reviewer.personId ? `FIND('${escapeFormulaString(reviewer.personId)}', ${assignee})` : "",
  ].filter(Boolean).join(", ");
  if (!mine && !reviewer.seesAll) return { rows: [], next: null };
  const wanted = [status === "All" ? "" : `{Status}='${escapeFormulaString(status)}'`, reviewer.seesAll ? "" : `OR(${mine})`].filter(Boolean);
  const formula = wanted.length ? `AND(${wanted.join(", ")})` : undefined;
  const { records, offset } = await listPage<ApplicationFields>("Applications", { filterByFormula: formula, offset: after });
  return { rows: records.map(mapApplicationRecord), next: offset ?? null };
}

export async function fetchApplicationById(id: string): Promise<Application | null> {
  if (!/^rec[a-zA-Z0-9]+$/.test(id)) return null;
  const record = await getRecord<ApplicationFields>("Applications", id);
  return record ? mapApplicationRecord(record) : null;
}

/** Accepted before today with an email but no People History stint. Today's may still be finishing. */
export async function fetchAcceptedWithoutHistory(): Promise<Application[]> {
  return (await listAllRecords<ApplicationFields>("Applications", {
    filterByFormula: "AND({Status}='Accepted', {Linked History}='', {Email}!='', IS_BEFORE({Review Date}, TODAY()))",
  })).map(mapApplicationRecord);
}

export async function fetchApplicationsById(ids: string[]): Promise<Application[]> {
  return (await listAllRecords<ApplicationFields>("Applications", { filterByFormula: recordIdOrFormula(ids) })).map(mapApplicationRecord);
}

/** Who reviews these applications. Null leaves them with no one. */
export async function assignApplications(ids: string[], personId: string | null): Promise<void> {
  await updateRecords("Applications", ids, { Assignee: personId ? [personId] : [] });
}

export type ReviewUpdateMeta = {
  /** Approve rating (Great / Good / Adequate / Needs Follow-up). */
  reviewRating?: string;
  /** Reject reason pill label. */
  rejectionReason?: string;
  /** Optional free-text note. */
  reviewNote?: string;
  /** People record id of the signed-in reviewer, linked into "Reviewer". */
  reviewerId?: string;
  /** Who it belongs to, when Airtable doesn't have that yet. */
  assigneeId?: string;
  /**
   * Hours to award, when the reviewer overrides what the volunteer requested
   * (e.g. crediting one hour per submitted item). Hours requests only.
   */
  hours?: number;
};

export async function updateApplicationStatus(
  id: string,
  status: "Accepted" | "Rejected",
  meta?: ReviewUpdateMeta | string
): Promise<Application> {
  const today = new Date().toISOString().slice(0, 10);
  const fields: Record<string, unknown> = {
    Status: status,
    "Review Date": today,
  };

  // Back-compat: third arg used to be a plain reviewNotes string
  const options: ReviewUpdateMeta =
    typeof meta === "string" ? { reviewNote: meta } : meta ?? {};

  if (options.reviewerId) fields["Reviewer"] = [options.reviewerId];
  if (options.assigneeId) fields["Assignee"] = [options.assigneeId];

  // "Review Rating" / "Rejection Reason" aren't real Airtable fields on this
  // table — fold the chosen label and note into "Review Notes" instead.
  const label = options.reviewRating || options.rejectionReason;
  const reviewNotes = [label, options.reviewNote].filter(Boolean).join("\n\n");
  if (reviewNotes) fields["Review Notes"] = reviewNotes;

  const updated = await updateRecord("Applications", id, fields);
  return mapApplicationRecord({
    id: updated.id,
    createdTime: "",
    fields: updated.fields as ApplicationFields,
  });
}

export async function createPersonFromApplication(
  app: Application
): Promise<Person> {
  // NOTE: do not write "Status". It is a computed field on People, derived from
  // the person's stints, and Airtable rejects the whole create with a 422
  // (INVALID_VALUE_FOR_COLUMN) if it is included — which silently orphaned every
  // approved volunteer until 2026-08-22.
  const fields: Record<string, unknown> = {
    Email: app.email,
    "First Name": app.firstName,
    "Last Name": app.lastName,
  };
  if (app.birthday) fields.Birthday = app.birthday;
  if (app.state) fields.State = app.state;
  if (app.country) fields.Country = app.country;
  if (app.languages.length) fields.Languages = app.languages;

  return withNewOptions(["State", "Country", "Languages"], fields, createPersonRecord);
}

async function createPersonRecord(
  fields: Record<string, unknown>,
  options?: { typecast?: boolean }
): Promise<Person> {
  const created = await createRecord("People", fields, options);
  return mapPersonRecord({
    id: created.id,
    createdTime: "",
    fields: created.fields as PersonFields,
  });
}

/** Coerce Airtable's assorted date shapes to YYYY-MM-DD. */
function toIsoDate(value?: string | null): string | undefined {
  const raw = value?.trim();
  if (!raw) return undefined;
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime())
    ? undefined
    : parsed.toISOString().slice(0, 10);
}

/**
 * Create the stint that puts someone on the roster.
 *
 * A person's "Status" is a formula over their stints: an open stint (Start Date
 * set, End Date empty) is what makes them read as Active. So this record — not
 * any field on People — is what activates them. Start Date is the application's
 * review date, i.e. when they were actually accepted, which is only "today" for
 * a live approval; a backfill must pass the real review date instead.
 */
export async function createPeopleHistoryForApplication(options: {
  personId?: string;
  applicationId: string;
  role: string;
  tracks: string[];
  school?: string | null;
  state?: string | null;
  country?: string | null;
  /** The application's Review Date. Falls back to today when it has none. */
  startDate?: string | null;
}): Promise<string> {
  const start =
    toIsoDate(options.startDate) ?? new Date().toISOString().slice(0, 10);
  const fields: Record<string, unknown> = {
    "Linked Application": [options.applicationId],
    // End Date is deliberately left unset — an open stint is what makes the
    // person's computed Status read "Active".
    "Start Date": start,
    Role: options.role,
  };
  if (options.personId) fields["Linked Person"] = [options.personId];
  if (options.tracks.length) fields.Track = options.tracks;
  if (options.school) fields.School = options.school;
  if (options.state) fields.State = options.state;
  if (options.country) fields.Country = options.country;

  // School and State are plain text here, so they never need to be left out.
  const created = await withNewOptions(["Track", "Country"], fields, (kept, options) => createRecord("People History", kept, options));
  return created.id;
}

/** People History rows as stored — only the fields callers here care about. */
export interface PeopleHistoryRecord {
  id: string;
  applicationIds: string[];
  personIds: string[];
  role: string | null;
}

/**
 * Every People History row, flattened to its link fields. Used to reconcile
 * history against People when an approval half-completed.
 */
export async function fetchAllPeopleHistory(): Promise<PeopleHistoryRecord[]> {
  const records = await listAllRecords<{
    "Linked Application"?: string[];
    "Linked Person"?: string[];
    Role?: string;
  }>("People History");

  return records.map((r) => ({
    id: r.id,
    applicationIds: asStringArray(r.fields["Linked Application"]),
    personIds: asStringArray(r.fields["Linked Person"]),
    role: r.fields.Role?.trim() || null,
  }));
}

/** Attach a People History row to the person it belongs to. */
export async function linkPersonToHistory(
  historyId: string,
  personId: string
): Promise<void> {
  await updateRecord("People History", historyId, {
    "Linked Person": [personId],
  });
}

/** Append-only diagnostics field on Applications — for dev-team eyes only, never rendered in the app UI. */
export async function updateApplicationOnboardingDetails(
  id: string,
  text: string
): Promise<void> {
  await updateRecord("Applications", id, { "Onboarding Details": text });
}

