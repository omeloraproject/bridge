import { notFound } from "next/navigation";
import { Studio } from "@/components/marketing/Studio";
import { requireMarketing } from "@/lib/marketing/access";
import { recentColors } from "@/lib/marketing/recent";
import { allAssets, allPosts } from "@/lib/marketing/store";
import { driveReady } from "@/lib/marketing/drive";

export const dynamic = "force-dynamic";

export default async function EditPost({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; await requireMarketing(`/marketing/studio/${id}`);
  const [posts, library] = await Promise.all([allPosts(), allAssets()]), post = posts.find((p) => p.id === id);
  if (!post?.design) notFound();
  return <Studio key={id} post={post} library={library} recent={recentColors(posts.filter((p) => p.id !== id))} drive={driveReady()} />;
}
