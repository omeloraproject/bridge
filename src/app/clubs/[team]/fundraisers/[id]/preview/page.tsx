import Link from "next/link";
import { Preview } from "@/components/clubs/Preview";
import { findProject } from "@/lib/clubs/records";
import { loadFundraiser } from "../../load";

export const dynamic = "force-dynamic";
export const metadata = { title: "Preview" };

export default async function PreviewPage({ params }: { params: Promise<{ team: string; id: string }> }) {
  const { f, base } = await loadFundraiser(params);
  const project = await findProject(f.projectId);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 bg-muted px-5 py-3 text-base sm:px-8"><p>This is a preview. Only your club can see it.</p><Link className="font-medium text-link underline underline-offset-4" href={base}>Back</Link></div>
      <Preview f={f} project={project} action={<p className="rounded-full bg-muted px-6 py-4 text-center text-lg font-medium text-muted-foreground">{f.kind === "ticketed" ? "Get tickets" : f.kind === "product" ? "Order now" : "Give"}</p>} />
    </>
  );
}
