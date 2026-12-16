import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({ error: "This workflow has been retired. Use Activities instead." }, { status: 410 });
}
