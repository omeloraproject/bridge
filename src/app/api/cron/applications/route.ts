import { finishAcceptances } from "@/lib/acceptance";
import { isCron } from "@/lib/cronAuth";
import { findRecordGaps } from "@/lib/recordsCheck";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Once a day, acceptances that stopped partway are finished, then anything still incomplete is logged. Directors see the same list on Home. Sends no email. */
export async function GET(request: Request) {
  if (!isCron(request)) return Response.json({ error: "Not found" }, { status: 404 });
  const finished = await finishAcceptances(), gaps = await findRecordGaps();
  if (gaps.length) console.warn("[records] incomplete", gaps.map((gap) => `${gap.problem}: ${gap.id}`));
  return Response.json({ finished, incomplete: gaps.length });
}
