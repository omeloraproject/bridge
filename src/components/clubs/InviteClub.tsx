import { Select } from "@omelora/sunrise";
import { inviteClub } from "@/app/(app)/admin/clubs/actions";
import { allClubs, type Project } from "@/lib/clubs/records";
import { ActionForm, SubmitButton } from "./ActionForm";
import { ClubSearch } from "./ClubSearch";

/** Makes a link for one club, with a message ready to send. Its first leader is approved automatically. */
export async function InviteClub({ id, event, projects }: { id: string; event: { id: string; projectIds: string[] } | null; projects: Project[] }) {
  const clubs = (await allClubs()).map((c) => ({ id: c.id, name: c.name, location: c.location }));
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
