"use server";
import { sendCode } from "@/app/signin/actions";
import { ClubError } from "@/lib/clubs/registration";
import { saveRegistration } from "@/lib/opportunities/register";

export type RegisterResult = { error?: string; email?: string; tooYoung?: boolean };

export async function register(form: FormData, next: string): Promise<RegisterResult> {
  // People can't see this box. Bots fill it in.
  if (form.get("website")) return { error: "We couldn't create your account. Please try again." };
  // We keep nothing about a child who's too young to have an account.
  if (form.get("age") === "child") return { tooYoung: true };
  try {
    const email = await saveRegistration(form), sent = await sendCode(email, next);
    return sent.error ? { error: sent.error } : { email };
  } catch (error) {
    if (error instanceof ClubError) return { error: error.message };
    console.error("[register]", error);
    return { error: "We couldn't create your account. Please try again in a moment." };
  }
}
