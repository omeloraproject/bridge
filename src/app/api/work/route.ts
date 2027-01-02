import { body, forMe } from "@/lib/opportunities/api";
import { startWork } from "@/lib/opportunities/work";

/** Start an assignment. */
export const POST = (request: Request) => forMe(async (person) => {
  const b = await body(request);
  return { id: await startWork(person, String(b.claimId ?? ""), typeof b.topicId === "string" && b.topicId ? b.topicId : null) };
});
