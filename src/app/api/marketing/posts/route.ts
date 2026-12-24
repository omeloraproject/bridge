import { asMarketing, body } from "@/lib/marketing/api";
import { savePost } from "@/lib/marketing/store";

export const POST = (request: Request) => asMarketing(async (email) => savePost(null, await body(request), email));
