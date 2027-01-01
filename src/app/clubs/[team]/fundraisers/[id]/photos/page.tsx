import Link from "next/link";
import { notFound } from "next/navigation";
import { FormIntro, FormPage } from "@omelora/sunrise/forms";
import { loadFundraiser } from "@/app/(app)/clubs/[team]/fundraisers/load";
import { longDate } from "@/lib/clubs/domain";
import { canSendPhotos } from "@/lib/clubs/photo-rules";
import { sentSoFar } from "@/lib/clubs/photos";
import { today } from "@/lib/clubs/records";
import { PhotosForm } from "./PhotosForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "Share your event photos" };

/** What a club sends us after its event: a few photos, and one thing it would change. */
export default async function PhotosPage({ params }: { params: Promise<{ team: string; id: string }> }) {
  const { me, f, base } = await loadFundraiser(params);
  if (!me.canEdit || f.status === "cancelled") notFound();
  const about = `${f.teamName}, ${f.title}${f.eventDate ? `, ${longDate(f.eventDate)}` : ""}`;
  if (!canSendPhotos(f, today())) return (
    <FormPage title="Share your event photos" description={about} share={false}>
      <FormIntro><p>You can send your photos here {f.eventDate ? `starting ${longDate(f.eventDate)}` : "once your event has taken place"}.</p><p><Link href={base}>Back to your fundraiser</Link></p></FormIntro>
    </FormPage>
  );
  return <PhotosForm team={f.teamId} id={f.id} about={about} back={base} sent={await sentSoFar(f)} />;
}
