import Link from "next/link";
import { buttonClasses, DashboardHeader, DashboardPage, EmptyState } from "@omelora/sunrise";
import { Back } from "@/components/work/Back";
import { AiReview } from "@/components/work/review/AiReview";
import { MOST_AT_ONCE, onlyFiles, promptFor } from "@/lib/opportunities/ai";
import { forReview, idsIn } from "@/lib/opportunities/distribution";
import { dataOf, workflowOf } from "@/lib/opportunities/work";
import { saveSuggestions } from "../actions";

export const dynamic = "force-dynamic";

export default async function PrepareAiReview({ searchParams }: { searchParams: Promise<{ ids?: string | string[] }> }) {
  const list = idsIn([(await searchParams).ids ?? []].flat()), works = await forReview(list), workflows = [...new Map(works.map((x) => [x.workflow, workflowOf(x)])).values()];
  return <DashboardPage width="md">
    <Back href={works.length === 1 ? `/review-resources/${works[0].id}` : "/review-resources"}>{works.length === 1 ? works[0].title : "Review Resources"}</Back>
    <DashboardHeader title="Prepare AI review" description={works.length ? `For ${works.length === 1 ? `"${works[0].title}"` : `${works.length} submissions`}. You'll use your own AI assistant, and you'll still decide everything yourself.` : undefined} />
    {works.length ? <>{list.length > works.length ? <p className="text-base text-muted-foreground">You can prepare up to {MOST_AT_ONCE} at a time, so we&apos;ve included {works.length} of the {list.length} you selected.</p> : null}
      <AiReview works={works.map((x) => ({ id: x.id, version: x.version, title: x.title, onlyFiles: onlyFiles(dataOf(x.data)) }))} prompt={promptFor(workflows)} download={`/api/review-resources/ai-package?ids=${works.map((x) => x.id).join(",")}`} save={saveSuggestions} /></>
      : <EmptyState description="Select one or more submissions first." action={<Link className={buttonClasses({ variant: "outline" })} href="/review-resources">Choose submissions</Link>} />}
  </DashboardPage>;
}
