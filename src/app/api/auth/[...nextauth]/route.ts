import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { handlers } from "@/auth";
import { ROLE_CHECK_EVERY } from "@/auth.config";

/**
 * Checking who's signed in normally saves the cookie again each time. Pages do that in the background, so a check that
 * finishes just after someone switches views would put the old view back. Save it only with the daily role check, which
 * is also what keeps people signed in.
 */
export async function GET(request: NextRequest) {
  const response = await handlers.GET(request);
  if (!request.nextUrl.pathname.endsWith("/session")) return response;
  const secureCookie = request.cookies.getAll().some((c) => c.name.startsWith("__Secure-authjs.session-token"));
  const token = await getToken({ req: request, secret: process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET ?? "", secureCookie }).catch(() => null);
  if (!token || Date.now() - Number(token.checkedAt ?? 0) > ROLE_CHECK_EVERY) return response;
  const headers = new Headers(response.headers);
  headers.delete("set-cookie");
  return new Response(response.body, { status: response.status, headers });
}

export const { POST } = handlers;
