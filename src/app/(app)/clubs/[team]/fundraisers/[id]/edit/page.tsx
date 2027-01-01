import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardHeader, DashboardPage, Notice } from "@omelora/sunrise";
import { isEditable, KIND_LABEL, type Kind } from "@/lib/clubs/domain";
import { ideaByKey } from "@/lib/clubs/catalog";
import { toDraft } from "@/lib/clubs/fundraisers";
import { findProject, today } from "@/lib/clubs/records";
import { loadFundraiser } from "../../load";
import { Editor } from "./Editor";

export const dynamic = "force-dynamic";
export const metadata = { title: "Set up your fundraiser" };

export default async function EditPage({ params }: { params: Promise<{ team: string; id: string }> }) {
  const { me, f, base } = await loadFundraiser(params);
  if (!isEditable(f.status) || !me.canEdit) redirect(base);
  const project = await findProject(f.projectId);
  return (
    <DashboardPage>
      <p className="-mb-6 text-base"><Link className="font-medium text-link" href={`/clubs/${f.teamId}`}>{f.teamName}</Link></p>
      <DashboardHeader title="Set up your fundraiser" description={`${ideaByKey(f.ideaKey)?.name ?? KIND_LABEL[f.kind as Kind]}. We've added some details to get you started, and you can edit any of them.`} />
      {f.reviewNote ? <Notice tone="warning"><strong className="font-medium">Requested changes:</strong> {f.reviewNote}</Notice> : null}
      <Editor teamName={f.teamName} team={f.teamId} id={f.id} draft={toDraft(f)} accent={f.accent} cover={f.cover ? `/api/clubs/cover/${f.id}?v=${f.cover.updatedAt.getTime()}` : null} fallback={project?.imageUrl ?? null}
        min={[today(), project?.start ?? ""].sort().pop()!} max={project?.end || undefined} />
    </DashboardPage>
  );
}
