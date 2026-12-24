import { redirect } from "next/navigation";
import { Studio, type Start } from "@/components/marketing/Studio";
import { isTemplate, templateById } from "@/graphics";
import { requireMarketing } from "@/lib/marketing/access";
import { recentColors } from "@/lib/marketing/recent";
import { suggestion } from "@/lib/marketing/sources";
import { allAssets, allPosts } from "@/lib/marketing/store";
import { driveReady } from "@/lib/marketing/drive";

/** Words that are the same nearly every time. Facts always start blank. */
const usual = (id: string) => Object.fromEntries(templateById(id).fields.flatMap((f) => (["label", "cta", "echo"].includes(f.id) ? [[f.id, f.example]] : [])));

export const dynamic = "force-dynamic";

export default async function NewPost({ searchParams }: { searchParams: Promise<{ template?: string; from?: string }> }) {
  await requireMarketing("/marketing/studio");
  const { template, from } = await searchParams, [idea, library, posts] = await Promise.all([from ? suggestion(from) : null, allAssets(), allPosts()]);
  const start: Start | null = idea ? { template: idea.template, text: idea.text, sourceKind: idea.kind, sourceId: idea.id, note: "We filled in what Bridge knows. Check it before you post." } : isTemplate(template) ? { template, text: usual(template) } : null;
  if (!start) redirect("/marketing/studio");
  return <Studio key={`${template}${from}`} start={start} library={library} recent={recentColors(posts)} drive={driveReady()} />;
}
