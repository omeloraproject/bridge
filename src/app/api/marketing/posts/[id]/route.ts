import { asMarketing, body } from "@/lib/marketing/api";
import { copyPost, deletePost, MarketingError, movePost, savePost } from "@/lib/marketing/store";

type Context = { params: Promise<{ id: string }> };
export const PUT = (request: Request, { params }: Context) => asMarketing(async (email) => savePost((await params).id, await body(request), email));
/** `{ to: "approved" }` changes where a post stands. `{ copy: true }` makes a new draft from it. */
export const PATCH = (request: Request, { params }: Context) => asMarketing(async (email) => {
  const { id } = await params, input = await body(request);
  if (input.copy === true) return copyPost(id, email);
  if (input.to) return movePost(id, input.to, email, input.url);
  throw new MarketingError("Nothing to change.");
});
export const DELETE = (_: Request, { params }: Context) => asMarketing(async () => deletePost((await params).id));
