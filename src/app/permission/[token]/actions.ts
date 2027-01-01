"use server";
import { attempt, field } from "@/lib/clubs/action";
import type { FormState } from "@/lib/clubs/form";
import { givePermission, WorkError } from "@/lib/opportunities/work";

export async function allow(_: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    if (form.get("agree") !== "yes") throw new WorkError("Check the box to give your permission.");
    await givePermission(field(form, "token", 80), Number(field(form, "version", 6)), field(form, "name", 120));
  });
}
