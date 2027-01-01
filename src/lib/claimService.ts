import { asStringArray, getRecord, listAllRecords, updateRecord, createRecord } from "./airtable/client";
import { fetchHoursForPerson } from "./airtable/hours";
import { isPastDue } from "./activityDates";
import { isPartnership } from "./partnerProgress";
import { withProjectLock } from "./activityLock";
import { hoursBelongsToClaim } from "./workReview";
import { isOngoing } from "./opportunities/catalog";

export class ClaimError extends Error {
  constructor(message: string, readonly status = 409) {
    super(message);
  }
}

type ClaimFields = {
  "Linked Person"?: string[];
  "Linked Activity"?: string[];
  Status?: string;
};

const OCCUPYING = new Set(["claimed", "in progress", "pending review", "completed"]);
const SIGNUP_STATUSES = new Set(["open", "active", "full"]);

function isOccupying(status: string | undefined) {
  return OCCUPYING.has((status?.trim() || "Claimed").toLowerCase());
}

/**
 * Sign a volunteer up for an activity from the public Activities board.
 * Safe to retry: an existing signup is returned as is. Capacity counts
 * occupying Claims plus legacy Linked Sign Ups, matching the Activities app.
 * Reads Airtable fresh (not the 60s cache) because it decides capacity.
 */
export async function claimActivity(personId: string, activityId: string): Promise<{ claimId: string; created: boolean }> {
  if (!/^rec[a-zA-Z0-9]+$/.test(activityId)) throw new ClaimError("Choose a valid activity.", 400);

  return withProjectLock(`activity:${activityId}`, async () => {
    const [activity, claimRecords] = await Promise.all([
      getRecord<Record<string, unknown>>("Activities", activityId),
      listAllRecords<ClaimFields>("Sign Ups"),
    ]);
    if (!activity) throw new ClaimError("This activity no longer exists.", 404);

    const forActivity = claimRecords.filter((record) => asStringArray(record.fields["Linked Activity"]).includes(activityId));
    const mine = forActivity
      .filter((record) => asStringArray(record.fields["Linked Person"]).includes(personId))
      .sort((a, b) => b.createdTime.localeCompare(a.createdTime));

    const existing = mine.find((record) => isOccupying(record.fields.Status));
    if (existing) return { claimId: existing.id, created: false };

    const status = String(activity.fields.Status || "").trim().toLowerCase();
    if (!SIGNUP_STATUSES.has(status)) throw new ClaimError("This activity isn't open for registration.");
    if (isPastDue(activity.fields["End Date"])) throw new ClaimError("Registration for this activity has closed.");

    // People who hold a Claim (any status) are counted by their Claims only.
    const occupying = new Set(
      forActivity.filter((record) => isOccupying(record.fields.Status)).flatMap((record) => asStringArray(record.fields["Linked Person"]))
    );
    const filled = occupying.size;
    const max = activity.fields["Slots Max"];
    const capacity = typeof max === "number" && max > 0 ? max : null;
    // An ongoing role never fills up, because each assignment has its own limit.
    if (!isOngoing(activityId, activity.fields["End Date"]) && (status === "full" || (capacity !== null && filled >= capacity))) throw new ClaimError("This activity is full.");

    const cancelled = mine.find((record) => !isOccupying(record.fields.Status));
    if (cancelled) {
      await updateRecord("Sign Ups", cancelled.id, {
        Status: "Claimed",
        ...(isPartnership(activity.fields) ? { "Partner Progress": "Registered" } : {}),
      });
      return { claimId: cancelled.id, created: false };
    }
    const created = await createRecord("Sign Ups", {
      "Linked Person": [personId],
      "Linked Activity": [activityId],
      Status: "Claimed",
      ...(isPartnership(activity.fields) ? { "Partner Progress": "Registered" } : {}),
      "Claimed Date": new Date().toISOString(),
    });
    return { claimId: created.id, created: true };
  });
}

/** Only work that hasn't been turned in yet. Finished work stays on someone's record. */
export const canCancel = (status: string) => ["claimed", "in progress"].includes((status.trim() || "Claimed").toLowerCase());

/** A director takes someone off an activity, which opens the spot. Shares the sign-up lock, so the spot is never counted twice. */
export async function cancelSignUp(personId: string, signUpId: string): Promise<void> {
  const found = await getRecord<ClaimFields>("Sign Ups", signUpId), activityId = asStringArray(found?.fields["Linked Activity"])[0] ?? null;
  await withProjectLock(`activity:${activityId ?? signUpId}`, async () => {
    const signUp = await getRecord<ClaimFields>("Sign Ups", signUpId);
    if (!signUp || !asStringArray(signUp.fields["Linked Person"]).includes(personId)) throw new ClaimError("We couldn't find this sign-up.", 404);
    if (!canCancel(signUp.fields.Status ?? "")) throw new ClaimError("This sign-up has already been completed or cancelled.");
    const hours = (await fetchHoursForPerson(personId)).filter((row) => hoursBelongsToClaim(row, { id: signUpId, activityId, isLegacySignUp: false }));
    if (hours.some((row) => row.status === "Submitted" || row.status === "Approved")) throw new ClaimError("This volunteer has already submitted hours for this activity, so the sign-up can't be cancelled.");
    await updateRecord("Sign Ups", signUpId, { Status: "Cancelled" });
  });
}
