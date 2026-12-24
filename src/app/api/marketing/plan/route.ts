import { asMarketing, body } from "@/lib/marketing/api";
import { planPosts } from "@/lib/marketing/store";

/** `{ moves: [{ id, plannedOn, plannedTime }] }`. All of them change, or none do. */
export const PATCH = (request: Request) => asMarketing(async (email) => planPosts((await body(request)).moves, email));
