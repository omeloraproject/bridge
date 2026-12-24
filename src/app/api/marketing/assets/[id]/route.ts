import { asMarketing, body, picture } from "@/lib/marketing/api";
import { deleteAsset, editAsset, MarketingError, pictureType } from "@/lib/marketing/store";
import { prisma } from "@/lib/prisma";

type Context = { params: Promise<{ id: string }> };
/** The picture itself, for people with Marketing access only. There's no public link to any of these. */
export const GET = (request: Request, { params }: Context) => asMarketing(async () => {
  const small = new URL(request.url).searchParams.has("small"), found = await prisma.marketingAsset.findUnique({ where: { id: (await params).id }, select: { type: true, file: { select: { data: !small, thumb: small } } } });
  const data = small ? found?.file?.thumb : found?.file?.data; if (!found || !data) throw new MarketingError("Not found", 404);
  return picture(pictureType(data) ?? found.type, data);
});
export const PATCH = (request: Request, { params }: Context) => asMarketing(async (email) => editAsset((await params).id, await body(request), email));
export const DELETE = (_: Request, { params }: Context) => asMarketing(async () => deleteAsset((await params).id));
