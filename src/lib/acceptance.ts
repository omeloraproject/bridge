import "server-only";
import { createPeopleHistoryForApplication, fetchAcceptedWithoutHistory, type Application } from "@/lib/airtable";
import { findOrCreatePersonByEmail } from "@/lib/peopleCache";

/**
 * Puts an accepted applicant on the roster: finds or creates their People record by email, then adds a People History
 * stint linked to both. Safe to run again. The handbook on our website describes the whole workflow.
 */
export async function recordAcceptance(app: Application): Promise<void> {
  if (app.fields["Linked History"]?.length) return;
  const person = await findOrCreatePersonByEmail(app);
  await createPeopleHistoryForApplication({
    personId: person?.id,
    applicationId: app.id,
    role: app.role || "Volunteer",
    tracks: app.tracks,
    school: app.school,
    state: app.state,
    country: app.country,
    startDate: app.fields["Review Date"],
  });
}

/** Finishes acceptances that were saved without a stint, so a failed step can't keep someone off the roster. Sends no email. */
export async function finishAcceptances(): Promise<number> {
  let finished = 0;
  for (const app of await fetchAcceptedWithoutHistory()) {
    try {
      await recordAcceptance(app);
      finished += 1;
    } catch (error) {
      console.error("[acceptance] could not finish", app.id, error);
    }
  }
  return finished;
}
