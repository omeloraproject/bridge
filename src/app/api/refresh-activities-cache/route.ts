import { NextResponse } from "next/server";
import { currentDirector } from "@/lib/directorAuth";
import { refreshActivitiesCache } from "@/lib/activitiesCache";

export const dynamic = "force-dynamic";

/** POST /api/refresh-activities-cache: directors only, since a refresh reads from Airtable. */
export async function POST() {
  if (!await currentDirector()) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  try {
    await refreshActivitiesCache({ all: true });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
