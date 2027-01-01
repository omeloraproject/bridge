import { finishAcceptances } from "@/lib/acceptance";
import { isCron } from "@/lib/cronAuth";
import { findRecordGaps } from "@/lib/recordsCheck";
import { assignNewApplications } from "@/lib/volunteerDirector";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Once a day, acceptances that stopped partway are finished, new volunteer applications are shared between the Volunteer Directors, who each get one email about theirs, and anything still incomplete is logged. Directors see the same list on Home. */
export async function GET(request: Request) {
  if (!isCron(request)) return Response.json({ error: "Not found" }, { status: 404 });
  const finished = await finishAcceptances().catch((error) => { console.error("[acceptance]", error); return 0; });
  const assigned = await assignNewApplications();
  const gaps = await findRecordGaps();
  if (gaps.length) console.warn("[records] incomplete", gaps.map((gap) => `${gap.problem}: ${gap.id}`));
  return Response.json({ finished, assigned, incomplete: gaps.length });
}
