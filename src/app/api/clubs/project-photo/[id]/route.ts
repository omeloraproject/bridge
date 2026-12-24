import { findProject } from "@/lib/clubs/records";

/** A project's own photo, from our address. Browsers won't export a poster that uses a picture from another site. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const project = await findProject((await params).id);
  // The address comes from Airtable, never from the visitor.
  const image = project?.imageUrl ? await fetch(project.imageUrl, { signal: AbortSignal.timeout(10_000) }).catch(() => null) : null;
  const type = image?.headers.get("content-type") ?? "";
  if (!image?.ok || !/^image\/(jpeg|png|webp)/.test(type)) return new Response("Not found", { status: 404 });
  return new Response(image.body, { headers: { "Content-Type": type, "Cache-Control": "private, max-age=600", "X-Content-Type-Options": "nosniff" } });
}
