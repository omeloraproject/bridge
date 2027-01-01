/**
 * Returns whether an Airtable review record is assigned to the signed-in user.
 * Airtable returns the Assignee field as a list of email values.
 */
export function isAssignedToEmail(
  assignees: readonly string[],
  email: string | null | undefined
): boolean {
  const normalizedEmail = email?.trim().toLowerCase();
  if (!normalizedEmail) return false;

  return assignees.some(
    (assignee) => assignee.trim().toLowerCase() === normalizedEmail
  );
}

/**
 * Supports both Airtable representations of Assignee: email lookup values and
 * linked People record IDs.
 */
export function isAssignedToReviewer(
  assignees: readonly string[],
  reviewer: ReviewerIdentity
): boolean {
  const personId = reviewer.personId?.trim();
  return (
    isAssignedToEmail(assignees, reviewer.email) ||
    Boolean(personId && assignees.some((assignee) => assignee === personId))
  );
}

/** Directors review the applications assigned to them. The Executive Director can review any, including ones nobody is assigned to. */
export function canReviewApplication(assignees: readonly string[], reviewer: ReviewerIdentity): boolean {
  return !!reviewer.seesAll || isAssignedToReviewer(assignees, reviewer);
}

/** Assigned work stays scoped; unassigned viewer requests enter the shared leader queue. */
export function canReviewHoursAssignment(assignees: readonly string[], reviewer: ReviewerIdentity): boolean {
  return assignees.length === 0 || isAssignedToReviewer(assignees, reviewer);
}

/** Stands for "nobody is assigned" in links and filters. */
export const NO_ONE = "none";

export type ReviewerIdentity = {
  email?: string | null;
  personId?: string | null;
  /** The Executive Director, whose applications aren't limited to their own. */
  seesAll?: boolean;
};
