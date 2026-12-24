import { asMarketing, picture } from "@/lib/marketing/api";
import { MarketingError } from "@/lib/marketing/store";
import { prisma } from "@/lib/prisma";

export const GET = (_: Request, { params }: { params: Promise<{ id: string }> }) => asMarketing(async () => {
  const found = await prisma.marketingPreview.findUnique({ where: { postId: (await params).id } }); if (!found) throw new MarketingError("Not found", 404);
  return picture(found.type, found.data);
});
