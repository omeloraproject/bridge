import { currentDirector } from "@/lib/directorAuth";
import { opportunityFor } from "@/lib/opportunities/catalog";
import { csv } from "@/lib/opportunities/csv";
import { idsIn } from "@/lib/opportunities/distribution";
import { whereFor } from "@/lib/opportunities/review";
import { licenseOf, PERMISSION_LABEL, permissionOf, statusLabel } from "@/lib/opportunities/status";
import { dataOf, workflowOf } from "@/lib/opportunities/work";
import { prisma } from "@/lib/prisma";

const on = (d: Date | null) => d?.toISOString().slice(0, 10) ?? "";

/** The ticked submissions as a spreadsheet, or everything the filters show when none are ticked. */
export async function GET(request: Request) {
  if (!(await currentDirector({ fresh: true }))) return new Response("Not found", { status: 404 });
  const q = new URL(request.url).searchParams, list = idsIn(q.getAll("ids")), where = whereFor(list.length ? { show: "all" } : Object.fromEntries(["show", "role", "org", "by", "sent", "find"].map((k) => [k, q.get(k) ?? ""])));
  const works = await prisma.work.findMany({ where: list.length ? { AND: [where, { id: { in: list } }] } : where, orderBy: { submittedAt: "desc" }, take: 2000, include: { deliveries: true } });
  const body = works.map((x) => { const w = workflowOf(x), d = x.deliveries, say = (k: "submittedAt" | "publishedAt" | "acceptedAt") => d.filter((y) => y[k]).map((y) => `${y.organization} (${on(y[k])})`).join("; "); return [x.id, x.title, opportunityFor(x.activityId)?.title, opportunityFor(x.activityId)?.organization, x.personName, statusLabel(x), x.version, on(x.submittedAt), x.reviewerName, w.publishes ? PERMISSION_LABEL[permissionOf(x, true)] : "Not needed", x.credit, w.publishes && x.share === "yes" ? licenseOf(w.id, dataOf(x.data)) : "", x.collection, say("submittedAt"), say("publishedAt"), say("acceptedAt"), d.flatMap((y) => y.url ?? []).join(" ")]; });
  return new Response(csv(["ID", "Title", "Role", "Organization", "Volunteer", "Status", "Version", "Sent in", "Reviewer", "Permission to publish", "Credit", "License", "Collection", "Sent to", "Published by", "Accepted by", "Public links"], body), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="resources-${on(new Date())}.csv"`, "Cache-Control": "private, no-store" } });
}
