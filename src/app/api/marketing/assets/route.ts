import { asMarketing } from "@/lib/marketing/api";
import { addAsset, allAssets, MarketingError } from "@/lib/marketing/store";

export const GET = () => asMarketing(allAssets);
export const POST = (request: Request) => asMarketing(async (email) => { const form = await request.formData().catch(() => null); if (!form) throw new MarketingError("That picture didn't come through. Try a smaller one."); return addAsset(form, email); });
