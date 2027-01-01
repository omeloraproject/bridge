import "server-only";
import { createRecord, escapeFormulaString, listAllRecords } from "@/lib/airtable/client";
import { getPersonByEmailDirect, isVolunteer, type Person } from "@/lib/airtable/people";
import { withNewOptions } from "@/lib/airtable/selectOptions";
import { withLock } from "@/lib/clubs/db";
import { prisma } from "@/lib/prisma";
import { isPlainEmail } from "@/lib/sign-in-code";
import { opportunityFor } from "./catalog";
import { WorkError } from "./work";

/** Set QUICK_REGISTRATION=off to send new people to the volunteer application instead. */
export const registrationOpen = () => process.env.QUICK_REGISTRATION !== "off";

const NOT_COUNTRIES = new Set(["AC", "CP", "CQ", "DG", "EA", "EU", "EZ", "IC", "QO", "TA", "UN", "XA", "XB", "ZZ", "AN", "BU", "CS", "DD", "FX", "NT", "QU", "SU", "TP", "YD", "YU", "ZR", "UK", "DY", "HV", "NH", "RH", "VD", "AQ", "BV", "HM", "TF", "UM"]);
let list: string[] | null = null;
/** Country names as Airtable has them. Picking from a list keeps typos out of its Country options. */
export function countries(): string[] {
  if (list) return list;
  const names = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" }), letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
  list = [...new Set(letters.flatMap((a) => letters.map((b) => a + b)).filter((code) => !NOT_COUNTRIES.has(code)).flatMap((code) => names.of(code) ?? []))].sort((a, b) => a.localeCompare(b));
  return list;
}

const clean = (v: FormDataEntryValue | null, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

/** Keep their answers until their code proves the email is theirs. Nothing goes to Airtable before that. */
export async function saveRegistration(form: FormData): Promise<string> {
  if (!registrationOpen()) throw new WorkError("Registration is closed right now.");
  const email = clean(form.get("email"), 200).toLowerCase(), firstName = clean(form.get("firstName"), 80), lastName = clean(form.get("lastName"), 80), age = clean(form.get("age"), 10), country = clean(form.get("country"), 80), activityId = clean(form.get("activityId"), 20);
  if (!firstName || !lastName) throw new WorkError("Enter your first and last name.");
  if (!isPlainEmail(email)) throw new WorkError("Enter a valid email address.");
  if (!["teen", "adult"].includes(age)) throw new WorkError("Select your age group.");
  if (!countries().includes(country)) throw new WorkError("Select your country.");
  const values = { firstName, lastName, ageGroup: age, country, state: clean(form.get("state"), 80) || null, school: clean(form.get("school"), 160) || null, activityId: opportunityFor(activityId) ? activityId : null };
  const before = await prisma.volunteerRegistration.findUnique({ where: { email } });
  // Someone who already has an account just signs in. Their first answers stay as they were.
  if (!before?.completedAt) await prisma.volunteerRegistration.upsert({ where: { email }, create: { email, ...values }, update: { ...values, createdAt: new Date() } });
  return email;
}

/**
 * Once the code is right: add them to People, with an application for directors to review as usual. They can begin right away.
 * Returns null when this email never registered, so sign-in carries on as before.
 */
export async function finishRegistration(address: string): Promise<Person | null> {
  const email = address.trim().toLowerCase();
  // Inside the lock this has to use the lock's own connection, or a server with one connection waits for itself.
  const pending = (db: Pick<typeof prisma, "volunteerRegistration"> = prisma) => db.volunteerRegistration.findFirst({ where: { email, completedAt: null, createdAt: { gt: new Date(Date.now() - 7 * 86400_000) } } });
  if (!registrationOpen() || !(await pending())) return null;
  return withLock(`register:${email}`, async (tx) => {
    const found = await getPersonByEmailDirect(email), r = await pending(tx);
    if (!r) return found;
    const applications = await listAllRecords<{ Status?: string; Role?: string }>("Applications", { filterByFormula: `LOWER({Email})='${escapeFormulaString(email)}'` });
    // A director already said no to this person, so this can't be a way around it.
    if (!found && applications.some((a) => a.fields.Status === "Rejected" && (!a.fields.Role || a.fields.Role === "Volunteer"))) return null;
    const place = { Country: r.country, ...(r.state ? { State: r.state } : {}) };
    const personId = found?.id ?? (await withNewOptions(["Country"], { Email: email, "First Name": r.firstName, "Last Name": r.lastName, ...place }, (fields, options) => createRecord("People", fields, options))).id;
    let applicationId = applications[0]?.id ?? null;
    if (!applicationId && !(found && isVolunteer(found))) {
      const role = opportunityFor(r.activityId);
      applicationId = (await withNewOptions(["Country"], {
        Email: email, "First Name": r.firstName, "Last Name": r.lastName, Role: "Volunteer", Track: ["Education"], Status: "Submitted", ...place, ...(r.school ? { School: r.school } : {}),
        "Application Date": new Date().toISOString().slice(0, 10), Comments: `Registered in Bridge${role ? ` to join ${role.title}` : ""}. Age group: ${r.ageGroup === "teen" ? "13 to 17" : "18 or older"}.`,
      }, (fields, options) => createRecord("Applications", fields, options))).id;
    }
    await tx.volunteerRegistration.update({ where: { email }, data: { personId, completedAt: new Date() } });
    return getPersonByEmailDirect(email);
  });
}

/** A club leader who also registered to volunteer gets the volunteer side too. */
export async function volunteers(person: Person, email: string): Promise<boolean> {
  if (isVolunteer(person)) return true;
  return !!(await prisma.volunteerRegistration.findFirst({ where: { email: email.trim().toLowerCase(), completedAt: { not: null }, personId: person.id }, select: { email: true } }));
}
