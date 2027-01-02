import { currentDirector } from "@/lib/directorAuth";
import { submissionFor } from "@/lib/opportunities/ai";
import { forReview, idsIn } from "@/lib/opportunities/distribution";
import { dataOf, workflowOf } from "@/lib/opportunities/work";

/** The work alone, without names, contact details, files or hours. */
export async function GET(request: Request) {
  if (!(await currentDirector({ fresh: true }))) return new Response("Not found", { status: 404 });
  const works = await forReview(idsIn(new URL(request.url).searchParams.getAll("ids")));
  if (!works.length) return new Response("Not found", { status: 404 });
  return new Response(JSON.stringify({ submissions: works.map((x) => submissionFor(workflowOf(x), { ...x, data: dataOf(x.data) })) }, null, 2), { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="review-package.json"`, "Cache-Control": "private, no-store" } });
}
