import { DashboardHeader, DashboardPage } from "@omelora/sunrise";
import { Planner } from "@/components/marketing/Planner";
import { Tabs } from "@/components/marketing/Tabs";
import { today } from "@/lib/clubs/records";
import { requireMarketing } from "@/lib/marketing/access";
import { allAssets, allPosts } from "@/lib/marketing/store";

export const dynamic = "force-dynamic";
export const metadata = { title: "Planner" };

export default async function PlannerPage() {
  await requireMarketing("/marketing/planner");
  const [posts, library] = await Promise.all([allPosts(), allAssets()]);
  return <DashboardPage width="lg"><DashboardHeader title="Marketing" /><Tabs /><Planner posts={posts} library={library} today={today()} /></DashboardPage>;
}
