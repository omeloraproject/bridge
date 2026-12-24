import { NextResponse } from "next/server";
import { allowed } from "@/lib/team/guard";
import { refreshActivitiesCache } from "@/lib/activitiesCache";

export const dynamic = "force-dynamic";

/** POST /api/refresh-activities-cache: directors only, since a refresh reads from Airtable. */
export async function POST() {
  if (!(await allowed("volunteers"))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  try {
    await refreshActivitiesCache();
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
