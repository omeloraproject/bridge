import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { clubsOf, isStaff } from "@/lib/clubs/access";

/** A draft's cover, for its own club. The public page serves its own copy once it's live. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const email = (await auth())?.user?.email?.toLowerCase();
  const cover = email ? await prisma.clubFundraiserCover.findUnique({ where: { fundraiserId: id }, include: { fundraiser: { select: { teamId: true } } } }) : null;
  if (!cover || !email || !((await clubsOf(email)).has(cover.fundraiser.teamId) || (await isStaff(email)))) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(cover.data), { headers: { "Content-Type": cover.type, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" } });
}
