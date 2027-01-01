import { currentDirector } from "@/lib/directorAuth";
import { packageFor } from "@/lib/opportunities/distribution";
import { director } from "@/lib/opportunities/review";
import { WorkError } from "@/lib/opportunities/work";

export const maxDuration = 120;

/** Makes the package and remembers that it was made, so this is a POST. */
export async function POST(request: Request, { params }: { params: Promise<{ batch: string }> }) {
  if (request.headers.get("sec-fetch-site") === "cross-site" || !(await currentDirector({ fresh: true }))) return new Response("Not found", { status: 404 });
  try {
    const made = await packageFor(await director(), (await params).batch);
    return new Response(new Uint8Array(made.bytes), { headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${made.name}"`, "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof WorkError) return Response.json({ error: error.message }, { status: error.status });
    console.error("[batches] package", error);
    return Response.json({ error: "We couldn't make the package. Please try again in a moment." }, { status: 500 });
  }
}
