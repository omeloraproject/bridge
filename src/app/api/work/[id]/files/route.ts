import { forMe } from "@/lib/opportunities/api";
import { fieldAt } from "@/lib/opportunities/schema";
import { addFile, MAX_FILE, WorkError, workflowOf } from "@/lib/opportunities/work";
import { prisma } from "@/lib/prisma";

/** Add a file to one question. What's allowed comes from the question, not from the browser. */
export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) => forMe(async (person) => {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_FILE + 100_000) throw new WorkError("That file is over 4 MB. Please make it smaller and try again.", 413);
  const { id } = await params, form = await request.formData().catch(() => null), file = form?.get("file"), work = await prisma.work.findFirst({ where: { id, personId: person.id }, select: { workflow: true } });
  if (!work) throw new WorkError("We couldn't find this assignment.", 404);
  const field = fieldAt(workflowOf(work), String(form?.get("path") ?? ""));
  if (!(file instanceof File) || field?.type !== "files") throw new WorkError("Please choose a file.", 400);
  return addFile(person.id, id, field.accept ?? "proof", file.name, Buffer.from(await file.arrayBuffer()));
});
