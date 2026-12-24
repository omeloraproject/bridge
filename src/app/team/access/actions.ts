"use server";
import { attempt, field } from "@/lib/clubs/action";
import type { FormState } from "@/lib/clubs/form";
import { ClubError } from "@/lib/clubs/registration";
import { getPersonByEmailDirect } from "@/lib/airtable/people";
import { prisma } from "@/lib/prisma";
import { requireExecutive } from "@/lib/team/guard";
import { clean, EXECUTIVE } from "@/lib/team/permissions";

/** Save exactly what's checked. Checking nothing takes everything away. */
export async function saveAccess(known: string | null, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const by = await requireExecutive(), email = (known ?? field(form, "email")).trim().toLowerCase();
    const person = email ? await getPersonByEmailDirect(email) : null;
    if (!person) throw new ClubError("We can't find that email in People. Check the spelling, or add them in Airtable first.");
    if (person.role === EXECUTIVE) throw new ClubError("The Executive Director always sees everything.");
    const permissions = clean(form.getAll("permission"));
    if (!known && !permissions.length) throw new ClubError("Pick at least one department.");
    await prisma.teamAccess.upsert({ where: { email }, create: { email, permissions, updatedBy: by }, update: { permissions, updatedBy: by } });
    return { ok: "Saved. It works right away. Their menu catches up within five minutes." };
  });
}
/** Go back to what their role normally gets. */
export async function resetAccess(email: string): Promise<FormState> {
  return attempt(async () => { await requireExecutive(); await prisma.teamAccess.deleteMany({ where: { email } }); return { ok: "They have their role's usual access again." }; });
}
