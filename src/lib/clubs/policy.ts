/**
 * How Phase 2 fundraisers collect money. Change the version whenever the meaning changes: clubs are asked to agree again.
 * Phase 1 clubs and fundraisers were never under this policy.
 */
export const POLICY = {
  version: "2026-12-24",
  headline: "Every payment is online",
  /** One line, for places without room for more. */
  short: "Supporters pay online, and the money goes to Omelora for your project. Your club never handles cash.",
  why: "Supporters get a receipt, your club never has to hold or send money, and we can show exactly what you raised.",
  rules: [
    "Supporters pay on your fundraiser page, by link or QR code. That includes sales at the door.",
    "Your club doesn't collect cash or checks.",
    "Nobody takes payments in a personal Venmo, Cash App, Zelle or PayPal account.",
    "Your school allows the club to fundraise this way.",
  ],
} as const;
