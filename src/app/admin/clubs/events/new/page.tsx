import { DashboardHeader, DashboardPage } from "@omelora/sunrise";
import { staffPage } from "@/lib/clubs/access";
import { openProjects, today } from "@/lib/clubs/records";
import { save } from "../actions";
import { EventForm } from "../EventForm";
import { startingValues } from "../values";

export const dynamic = "force-dynamic";
export const metadata = { title: "New event" };

export default async function NewEventPage() {
  const [, projects] = await Promise.all([staffPage(), openProjects()]);
  return <DashboardPage><DashboardHeader title="New event" description="One place and one day for many clubs. Nobody sees it until you open it." /><EventForm action={save.bind(null, null)} values={startingValues(today())} projects={projects} locked={false} /></DashboardPage>;
}
