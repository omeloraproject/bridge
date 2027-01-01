import "server-only";
import { NextResponse } from "next/server";
import { me, WorkError, type Me } from "./work";

/** Run a volunteer's request on their own work. Problems they can fix come back as text, and anything else is logged. */
export async function forMe(run: (person: Me) => Promise<unknown>): Promise<Response> {
  const person = await me();
  if (!person) return NextResponse.json({ error: "Please sign in again. Your answers are saved on this device." }, { status: 401 });
  try { return NextResponse.json((await run(person)) ?? { ok: true }); }
  catch (error) {
    if (error instanceof WorkError) return NextResponse.json({ error: error.message, problems: error.problems }, { status: error.status });
    console.error("[api/work]", error);
    return NextResponse.json({ error: "We couldn't save that just now. Please try again in a moment." }, { status: 503 });
  }
}
/** A JSON body up to 1 MB. Files go separately. */
export async function body(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > 1_000_000) throw new WorkError("This is too long to save. Please shorten it, or upload a PDF instead.", 413);
  try { const v: unknown = JSON.parse(text); if (v && typeof v === "object" && !Array.isArray(v)) return v as Record<string, unknown>; } catch { /* Said below. */ }
  throw new WorkError("We couldn't read that request.", 400);
}
