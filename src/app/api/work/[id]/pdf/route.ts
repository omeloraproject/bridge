import { currentDirector } from "@/lib/directorAuth";
import { documentFor } from "@/lib/opportunities/document";
import { me } from "@/lib/opportunities/work";
import { prisma } from "@/lib/prisma";

export const maxDuration = 60;

/** The work as a PDF: the student's pages, or the teacher's with answers. ?version= opens an earlier one. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, query = new URL(request.url).searchParams, person = await me();
  const work = await prisma.work.findUnique({ where: { id } });
  if (!work || !(work.personId === person?.id || (await currentDirector()))) return new Response("Not found", { status: 404 });
  const made = await documentFor(work, query.get("for") === "teacher" ? "teacher" : "student", Number(query.get("version")) || null);
  if (!made) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(made.bytes), { headers: { "Content-Type": made.type, "Content-Disposition": `${query.has("download") && made.type === "application/pdf" ? "attachment" : "inline"}; filename="${made.name}"`, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer",
    ...(made.type.startsWith("text/html") ? { "Content-Security-Policy": "default-src 'none'; img-src data:; style-src 'unsafe-inline'" } : {}) } });
}
