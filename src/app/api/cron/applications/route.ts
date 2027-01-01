import { finishAcceptances } from "@/lib/acceptance";
import { isCron } from "@/lib/cronAuth";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Once a day, acceptances that stopped partway are finished. Sends no email. */
export async function GET(request: Request) {
  if (!isCron(request)) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({ finished: await finishAcceptances() });
}
