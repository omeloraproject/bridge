import { Select } from "@omelora/sunrise";
import { inviteClub } from "@/app/(app)/admin/clubs/actions";
import { allClubs, type Project } from "@/lib/clubs/records";
import { ActionForm, SubmitButton } from "./ActionForm";
import { ClubSearch } from "./ClubSearch";

/** Makes a link for one club, with a message ready to send. Its first leader is approved automatically. */
export async function InviteClub({ id, event, projects }: { id: string; event: { id: string; projectIds: string[] } | null; projects: Project[] }) {
  const known = await allClubs().catch((error) => { console.error("[clubs] list", error); return null; });
  // Without the list, a club we already know could be added twice.
  if (!known) return <p className="text-base">We couldn&apos;t load the list of clubs from Airtable. Please try again in a few minutes.</p>;
  const clubs = known.map((c) => ({ id: c.id, name: c.name, location: c.location }));
  return (
    <ActionForm action={inviteClub}>
      <div className="grid gap-4 sm:grid-cols-2">
        <ClubSearch id={id} clubs={clubs} />
        {event ? <><input type="hidden" name="event" value={event.id} /><input type="hidden" name="projectId" value={event.projectIds[0]} /></> : <Select label="Project" name="projectId" id={`${id}-project`}>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>}
      </div>
      <div><SubmitButton variant="secondary" pending="Creating link…">Create link</SubmitButton></div>
    </ActionForm>
  );
}
