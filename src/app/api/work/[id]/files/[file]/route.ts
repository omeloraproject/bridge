import { currentDirector } from "@/lib/directorAuth";
import { fileResponse, me } from "@/lib/opportunities/work";
import { prisma } from "@/lib/prisma";

/** Only the person who added it and directors. To anyone else it doesn't exist. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string; file: string }> }) {
  const { id, file } = await params, person = await me();
  const mine = !!person && !!(await prisma.work.findFirst({ where: { id, personId: person.id }, select: { id: true } }));
  return mine || (await currentDirector()) ? fileResponse(id, file) : new Response("Not found", { status: 404 });
}
