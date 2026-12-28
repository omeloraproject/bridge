import { timingSafeEqual } from "node:crypto";
import { pretendToday, runReminders } from "@/lib/clubs/reminders";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const same = (a: string, b: string) => { const [x, y] = [Buffer.from(a), Buffer.from(b)]; return x.length === y.length && timingSafeEqual(x, y); };

/** Vercel calls this once a day with CRON_SECRET (see vercel.json). Nothing is sent until CLUB_REMINDERS is 1. Add ?dry=1 to only list what would go out. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (process.env.CLUBS_ENABLED !== "1" || !secret || !same(request.headers.get("authorization") ?? "", `Bearer ${secret}`)) return Response.json({ error: "Not found" }, { status: 404 });
  const query = new URL(request.url).searchParams;
  return Response.json(await runReminders({ day: pretendToday(query.get("today")), dry: process.env.CLUB_REMINDERS !== "1" || query.get("dry") === "1" }));
}
