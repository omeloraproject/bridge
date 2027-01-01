/**
 * How Phase 2 fundraisers collect money. Change the version whenever the meaning changes: clubs are asked to agree again.
 * Phase 1 clubs and fundraisers were never under this policy.
 */
export const POLICY = {
  version: "2026-12-24",
  headline: "Every payment is online",
  /** One line, for places without room for more. */
  short: "Supporters pay online, and the proceeds go directly toward your project, so your club never handles cash.",
  why: "Every supporter receives a receipt, your club never has to hold or transfer funds, and we can report exactly what you raised.",
  rules: [
    "Supporters pay on your fundraising page by link or QR code, including at the door.",
    "Your club does not collect cash or checks.",
    "Payments are never collected through a personal Venmo, Cash App, Zelle or PayPal account.",
    "Your school permits the club to fundraise this way.",
  ],
} as const;
