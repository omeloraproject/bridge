"use server";
import { ClubError, startRegistration } from "@/lib/clubs/registration";
import { sendCode } from "@/app/signin/actions";

export type JoinResult = { error?: string; stopped?: boolean; email?: string; next?: string };

export async function register(form: FormData): Promise<JoinResult> {
  if (process.env.CLUBS_ENABLED !== "1") return { error: "Registration isn't open yet." };
  // People can't see this box. Bots fill it in.
  if (form.get("website")) return { stopped: true };
  try {
    const result = await startRegistration(form);
    if (result === "not-eligible") return { stopped: true };
    const next = `/welcome?r=${result.registrationId}`;
    const sent = await sendCode(result.email, next);
    return sent.error ? { error: `${sent.error} Your answers have been saved.` } : { email: result.email, next };
  } catch (error) {
    if (error instanceof ClubError) return { error: error.message };
    console.error("[clubs] registration", error);
    return { error: "We couldn't submit your registration. Please try again in a moment." };
  }
}
