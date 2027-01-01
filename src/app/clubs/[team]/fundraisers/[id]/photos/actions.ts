"use server";
import { editable } from "@/app/(app)/clubs/[team]/fundraisers/load";
import { attempt } from "@/lib/clubs/action";
import type { FormState } from "@/lib/clubs/form";
import { finishSending } from "@/lib/clubs/photos";

export async function finish(teamId: string, id: string, feedback: string): Promise<FormState> {
  return attempt(async () => { const { f, by } = await editable(teamId, id); await finishSending(f, String(feedback ?? ""), by); });
}
