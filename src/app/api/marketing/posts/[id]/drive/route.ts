import { today } from "@/lib/clubs/records";
import { asMarketing } from "@/lib/marketing/api";
import { saveToDrive } from "@/lib/marketing/drive";
import { MarketingError, pictureType } from "@/lib/marketing/store";

export const POST = (request: Request, { params }: { params: Promise<{ id: string }> }) => asMarketing(async () => {
  const form = await request.formData().catch(() => null), file = form?.get("file"), name = String(form?.get("name") ?? "").replace(/[^\w. -]/g, "").slice(0, 90) || "graphic.png";
  if (!(file instanceof Blob) || file.size > 4_200_000) throw new MarketingError("That file is too big to send. Download it instead.");
  const data = Buffer.from(await file.arrayBuffer()), type = pictureType(data); if (!type) throw new MarketingError("That picture didn't come through. Try again.");
  return saveToDrive((await params).id, name, type, data, today());
});
