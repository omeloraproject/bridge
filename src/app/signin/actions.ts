"use server";
import { signIn } from "@/auth";
import { checkCode, codeSignInPath, isPlainEmail, safeNext } from "@/lib/sign-in-code";

/** Email a six-digit code. Says the same thing whether or not we know the address. */
export async function sendCode(email: string, next: string): Promise<{ error?: string }> {
  const address = email.trim().toLowerCase();
  if (!isPlainEmail(address)) return { error: "Check your email address." };
  try {
    const to = await signIn("email", { email: address, redirect: false, redirectTo: safeNext(next) });
    if (typeof to === "string" && /[?&]error=/.test(to)) throw new Error(to);
    return {};
  } catch (error) {
    if ((error as { type?: string })?.type === "AccessDenied" || /AccessDenied/.test(String(error))) return { error: "We've already sent several codes to this address. Please check your email, or try again in an hour." };
    console.error("[signin] code not sent", error);
    return { error: "We couldn't send your code. Please try again in a moment." };
  }
}

/** Check the code, then say where the browser should go to finish signing in. */
export async function useCode(email: string, code: string, next: string): Promise<{ error?: string; go?: string }> {
  const digits = code.replace(/\D/g, "");
  if (digits.length !== 6 || !isPlainEmail(email)) return { error: "Enter the six digits from your email." };
  const result = await checkCode(email, digits);
  if (result === "locked") return { error: "Too many attempts. Please wait an hour, then request a new code." };
  if (result === "wrong") return { error: "That code is incorrect. Please use the most recent one we sent you." };
  return { go: codeSignInPath(email, digits, next) };
}
