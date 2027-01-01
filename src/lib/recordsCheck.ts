import "server-only";
import { cachedRecords } from "@/lib/airtable/client";

/** Where each table is in Airtable, for links. */
const TABLES = { Applications: "tblEQTdnPx8F2p8ZC", "People History": "tblExQQiZA2TKagD2", Hours: "tbl6wfy7MPMCZAY7Z" } as const;
type Table = keyof typeof TABLES;
type Fields = Record<string, unknown>;

export type RecordGap = { id: string; problem: string; label: string; url: string };

const text = (value: unknown) => (Array.isArray(value) ? value.join(" ") : String(value ?? "")).trim();
/** Someone already looked and couldn't find it. The handbook explains this note. */
const knownUnknown = (fields: Fields) => /\bunknown:/i.test(`${text(fields.Notes)}\n${text(fields["Review Notes"])}`);

/** Records missing something they always need. Airtable does the picking, so this is three small requests. */
export async function findRecordGaps(): Promise<RecordGap[]> {
  const today = new Date().toISOString().slice(0, 10);
  const find = async (table: Table, formula: string, fields: string[], problem: string, label: (f: Fields) => string) =>
    (await cachedRecords<Fields>(table, formula, fields)).filter((r) => !knownUnknown(r.fields)
      // An acceptance from today may still be finishing.
      && !(table === "Applications" && text(r.fields["Review Date"]).slice(0, 10) === today))
      .map((r) => ({ id: r.id, problem, label: label(r.fields), url: `https://airtable.com/${process.env.AIRTABLE_BASE_ID}/${TABLES[table]}/${r.id}` }));
  const name = (f: Fields) => [text(f["First Name"]), text(f["Last Name"])].filter(Boolean).join(" ");
  return (await Promise.all([
    find("Applications", "AND({Status}='Accepted', {Linked History}='')", ["First Name", "Last Name", "Review Date", "Review Notes"], "Accepted, but not added to the volunteer list", (f) => name(f) || "Unnamed applicant"),
    find("People History", "{Linked Person}=''", ["Role", "Notes"], "A role that isn't linked to a person", (f) => text(f.Role) || "Unnamed role"),
    find("Hours", "AND({Status}='Approved', {Hours}='')", ["First Name", "Last Name", "Review Notes"], "Approved without a number of hours", (f) => name(f) || "Unnamed volunteer"),
  ])).flat();
}
