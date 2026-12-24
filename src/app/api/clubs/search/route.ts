import { NextResponse } from "next/server";
import { allClubs } from "@/lib/clubs/records";

/** Clubs we already know, by name, for the registration form. Names and towns only. */
export async function GET(request: Request) {
  if (process.env.CLUBS_ENABLED !== "1") return NextResponse.json({ clubs: [] }, { status: 404 });
  const words = (new URL(request.url).searchParams.get("q") ?? "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).slice(0, 6);
  if (words.join("").length < 3) return NextResponse.json({ clubs: [] });
  const clubs = (await allClubs()).filter((c) => { const text = `${c.name} ${c.location}`.toLowerCase(); return words.every((w) => text.includes(w)); });
  return NextResponse.json({ clubs: clubs.slice(0, 6) });
}
