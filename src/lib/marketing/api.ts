import "server-only";
import { marketingUser } from "./access";
import { MarketingError } from "./store";

/** Every Marketing API call goes through here: check who it is, do the work, and turn problems into plain words. */
export async function asMarketing(work: (email: string) => Promise<unknown>): Promise<Response> {
  const email = await marketingUser();
  // The same answer whether the address is wrong or the person isn't allowed.
  if (!email) return Response.json({ error: "Not found" }, { status: 404 });
  try {
    const result = await work(email);
    return result instanceof Response ? result : Response.json(result ?? { ok: true }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof MarketingError) return Response.json({ error: error.message }, { status: error.status });
    console.error("[marketing]", error);
    return Response.json({ error: "That didn't work. Try again in a minute." }, { status: 500 });
  }
}
export const body = async (request: Request): Promise<Record<string, unknown>> => { const v = await request.json().catch(() => null); if (!v || typeof v !== "object" || Array.isArray(v)) throw new MarketingError("That didn't come through. Try again."); return v; };
export const picture = (type: string, data: Uint8Array) => new Response(new Uint8Array(data), { headers: { "Content-Type": type, "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" } });
