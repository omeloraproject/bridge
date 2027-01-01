import { Workspace } from "@/components/work/Workspace";
import { me, roleFor } from "@/lib/opportunities/work";
import ActivityViewer from "./ActivityViewer";

export const dynamic = "force-dynamic";

/** One of someone's activities. Ongoing roles have their own workspace, and everything else keeps the original form. */
export default async function ActivityPage({ params }: { params: Promise<{ slug: string }> }) {
  const person = await me(), role = person && (await roleFor(person.id, decodeURIComponent((await params).slug)));
  return person && role ? <Workspace person={person} role={role} /> : <ActivityViewer />;
}
