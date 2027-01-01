"use server";
import { editable } from "@/app/(app)/clubs/[team]/fundraisers/load";
import { attempt } from "@/lib/clubs/action";
import type { FormState } from "@/lib/clubs/form";
import { finishSending, takeBack } from "@/lib/clubs/photos";

export async function finish(teamId: string, id: string, feedback: string): Promise<FormState> {
  return attempt(async () => { const { f, by } = await editable(teamId, id); await finishSending(f, String(feedback ?? ""), by); });
}
/** Remove a photo the club already sent. */
export async function removeSent(teamId: string, id: string, photoId: string): Promise<FormState> {
  return attempt(async () => { const { f } = await editable(teamId, id); await takeBack(f, String(photoId ?? "")); });
}
