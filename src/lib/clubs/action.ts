import "server-only";
import { refresh, updateTag } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import { ClubError } from "./registration";
import type { FormState } from "./form";

/**
 * Pages someone opened a moment ago are kept in their browser, so going back is instant. A save drops those copies, or the
 * next page could be from before it. Nothing on the server is saved under this tag.
 */
const dropOldPages = () => updateTag("bridge:saved");

/** Run a save, then show the page as it is now. Problems the person can fix come back as text; anything else is logged and gets a plain apology. */
export async function attempt(work: () => Promise<FormState | void>): Promise<FormState> {
  try {
    const result = (await work()) ?? null;
    dropOldPages();
    refresh();
    return result;
  } catch (error) {
    // Moving on to another page after saving arrives here too.
    dropOldPages();
    unstable_rethrow(error);
    if (error instanceof ClubError) return { error: error.message };
    console.error("[clubs]", error);
    return { error: "We couldn't save that change. Please try again in a moment, and email us if the problem continues." };
  }
}
export const field = (form: FormData, name: string, max = 200) => {
  const v = form.get(name);
  return typeof v === "string" ? v.trim().slice(0, max) : "";
};
