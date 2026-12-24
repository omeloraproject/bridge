import { DashboardHeader, DashboardPage } from "@omelora/sunrise";
import { Ideas, Recent, TemplateGrid } from "@/components/marketing/Home";
import { Tabs } from "@/components/marketing/Tabs";
import { requireMarketing } from "@/lib/marketing/access";
import { suggestions } from "@/lib/marketing/sources";
import { allPosts } from "@/lib/marketing/store";

export const dynamic = "force-dynamic";

export default async function StudioHome() {
  await requireMarketing("/marketing/studio");
  const posts = await allPosts(), ideas = await suggestions(posts);
  return (
    <DashboardPage width="lg">
      <DashboardHeader title="Marketing" />
      <Tabs />
      <Recent posts={posts.filter((p) => p.kind === "design" && p.status !== "published").slice(0, 4)} />
      <Ideas list={ideas} />
      <TemplateGrid />
    </DashboardPage>
  );
}
