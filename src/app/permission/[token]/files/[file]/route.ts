import { prisma } from "@/lib/prisma";
import { filesIn } from "@/lib/opportunities/schema";
import { dataOf, fileResponse, permissionRequest, workflowOf } from "@/lib/opportunities/work";

/** A file in the version a parent or guardian was asked about. Nothing else from the work opens here. */
export async function GET(_: Request, { params }: { params: Promise<{ token: string; file: string }> }) {
  const { token, file } = await params, work = await permissionRequest(token);
  if (!work) return new Response("Not found", { status: 404 });
  const sent = await prisma.workVersion.findUnique({ where: { workId_version: { workId: work.id, version: work.version } } });
  if (!sent || !filesIn(workflowOf(work), dataOf(sent.data)).some((f) => f.id === file)) return new Response("Not found", { status: 404 });
  return fileResponse(work.id, file);
}
