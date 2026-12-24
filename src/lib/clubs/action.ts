import "server-only";
import { refresh } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { ClubError } from "./registration";
import type { FormState } from "./form";

/** Run a save, then show the page as it is now. Problems the person can fix come back as text; anything else is logged and gets a plain apology. */
export async function attempt(work: () => Promise<FormState | void>): Promise<FormState> {
  try {
    const result = (await work()) ?? null;
    refresh();
    return result;
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof ClubError) return { error: error.message };
    console.error("[clubs]", error);
    return { error: "That didn't save. Try again in a minute. If it keeps happening, email us." };
  }
}
export const field = (form: FormData, name: string, max = 200) => {
  const v = form.get(name);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
};
