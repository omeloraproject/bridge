import { auth } from "@/auth";
import { editable } from "@/app/(app)/clubs/[team]/fundraisers/load";
import { NotAllowed } from "@/lib/clubs/access";
import { MAX_PHOTO_BYTES } from "@/lib/clubs/photo-rules";
import { savePhoto } from "@/lib/clubs/photos";
import { ClubError } from "@/lib/clubs/registration";

const no = (status: number, error: string) => Response.json({ error }, { status });

/** One photo from a club's event. It has its own address because photos are larger than a form action accepts. */
export async function POST(request: Request, { params }: { params: Promise<{ team: string; id: string }> }) {
  if (process.env.CLUBS_ENABLED !== "1") return no(404, "Not found");
  // Only our own pages can send here.
  if (request.headers.get("sec-fetch-site") !== "same-origin" && request.headers.get("origin") !== new URL(request.url).origin) return no(403, "Please send your photos from Bridge.");
  if (!(await auth())?.user?.email) return no(401, "Please sign in first.");
  if (Number(request.headers.get("content-length")) > MAX_PHOTO_BYTES + 10_000) return no(413, "That photo is too large. Please try another one.");
  try {
    const { team, id } = await params, { f } = await editable(team, id), form = await request.formData().catch(() => null), photo = form?.get("photo");
    if (!form) return no(400, "Choose a photo first.");
    if (form.get("permission") !== "yes") return no(400, "Please confirm that everyone pictured has given permission.");
    if (!(photo instanceof File)) return no(400, "Choose a photo first.");
    await savePhoto(f, Buffer.from(await photo.arrayBuffer()));
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof ClubError) return no(400, error.message);
    if (error instanceof NotAllowed) return no(403, error.message);
    console.error("[photos]", error);
    return no(500, "We couldn't upload that photo.");
  }
}
