import { NextResponse } from "next/server";
import { cancelSignUp, ClaimError } from "@/lib/claimService";
import { requireAdminDirector } from "@/lib/directorAuth";
import { endRole, volunteerRecord } from "@/lib/volunteerRecord";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ personId: string }> };
const isId = (id: unknown): id is string => typeof id === "string" && /^rec[a-zA-Z0-9]+$/.test(id);

async function answer(context: Context, change?: (personId: string, viewer: { personId: string; role: string | null }) => Promise<void>) {
  try {
    const [{ personId }, director] = await Promise.all([context.params, requireAdminDirector()]);
    if (!director) return NextResponse.json({ error: "Director access required" }, { status: 403 });
    if (!isId(personId)) return NextResponse.json({ error: "We couldn't find this volunteer." }, { status: 404 });
    await change?.(personId, director);
    return NextResponse.json(await volunteerRecord(personId, director));
  } catch (error) {
    if (error instanceof ClaimError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("[volunteer]", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: change ? "We couldn't save this change. Please try again." : "We couldn't load this volunteer's roles." }, { status: 503 });
  }
}

export const GET = (_request: Request, context: Context) => answer(context);

/** Ends a role or cancels a sign-up, then returns the updated record. */
export async function POST(request: Request, context: Context) {
  const body = await request.json().catch(() => null) as { action?: unknown; id?: unknown } | null, id = body?.id;
  if (!isId(id) || (body?.action !== "end-role" && body?.action !== "cancel-sign-up")) return NextResponse.json({ error: "We couldn't save this change. Please try again." }, { status: 400 });
  return answer(context, (personId, viewer) => body.action === "end-role" ? endRole(personId, id, viewer) : cancelSignUp(personId, id));
}
