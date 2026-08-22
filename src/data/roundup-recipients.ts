/**
 * Volunteers who received a welcome email with the broken Discord invite in
 * August 2026. That send is finished.
 *
 * The addresses are private, so they're never saved in this repo. To use the
 * "affected" audience again, set ROUNDUP_AFFECTED_RECIPIENTS to a list of email
 * addresses separated by commas.
 */
export const BROKEN_LINK_RECIPIENTS: readonly string[] = (process.env.ROUNDUP_AFFECTED_RECIPIENTS ?? "")
  .split(",")
  .map((email) => email.trim())
  .filter(Boolean);
