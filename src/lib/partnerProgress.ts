export const PARTNER_PROGRESS = [
  "Registered",
  "Application Submitted",
  "Awaiting Selection",
  "Accepted",
  "Onboarding",
  "Actively Volunteering",
  "Completed",
  "Not Selected",
  "Withdrawn",
] as const;

export type PartnerProgress = typeof PARTNER_PROGRESS[number];

export function isPartnerProgress(value: unknown): value is PartnerProgress {
  return typeof value === "string" &&
    PARTNER_PROGRESS.some(status => status === value);
}

export function isPartnership(fields: { "Opportunity Source"?: unknown }): boolean {
  return String(fields["Opportunity Source"] || "").trim().toLowerCase() === "partnership";
}

export function applicationUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}


export const CREDIT_TYPES = [
  "Application", "Training", "Volunteer Work",
] as const;

export type CreditType = typeof CREDIT_TYPES[number];

export function isCreditType(value: unknown): value is CreditType {
  return CREDIT_TYPES.some(type => type === value);
}

export function allowsApplicationCredit(fields: {
  "Opportunity Source"?: unknown;
  "Application Credit"?: unknown;
}): boolean {
  return isPartnership(fields) && fields["Application Credit"] === true;
}
