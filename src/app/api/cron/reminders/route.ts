import { isCron } from "@/lib/cronAuth";
import { saveEveryRecord } from "@/lib/clubs/event-record";
import { pretendToday, runReminders } from "@/lib/clubs/reminders";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Vercel calls this once a day with CRON_SECRET (see vercel.json). It brings Airtable's totals up to date, then sends reminders. Nothing is sent until CLUB_REMINDERS is 1. Add ?dry=1 to only list what would go out. */
export async function GET(request: Request) {
  if (process.env.CLUBS_ENABLED !== "1" || !isCron(request)) return Response.json({ error: "Not found" }, { status: 404 });
  const query = new URL(request.url).searchParams;
  const day = pretendToday(query.get("today")), look = query.get("dry") === "1";
  const records = look ? null : await saveEveryRecord(day);
  return Response.json({ ...(await runReminders({ day, dry: process.env.CLUB_REMINDERS !== "1" || look })), records });
}
