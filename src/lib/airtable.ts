/** Domain facade. Implementations live in the one-word `airtable` folder. */
export type { AirtableAttachment } from "./airtable/client";
export * from "./airtable/people";
export * from "./airtable/applications";
export * from "./airtable/hours";
export * from "./airtable/submissions";
export * from "./airtable/activities";
export * from "./airtable/hours-work";
export * from "./airtable/claims";

export interface PendingReviewCounts {
  applications: number;
  /** Of those, how many nobody is assigned to. Only counted for the Executive Director. */
  unassigned: number;
  /** Who they're waiting on, longest wait first. Only for the Executive Director. */
  waitingOn: { id: string; name: string; count: number; oldest: string }[];
  hours: number;
  /** New volunteer activities that need approval before anyone can sign up. */
  activities: number;
  /** Work from the ongoing roles that nobody has decided on. */
  resources: number;
}
