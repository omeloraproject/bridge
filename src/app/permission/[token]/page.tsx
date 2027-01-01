import { notFound } from "next/navigation";
import { FormIntro, FormPage, FormSection } from "@omelora/sunrise/forms";
import { BRAND } from "@omelora/sunrise/brand";
import { WorkView } from "@/components/work/WorkView";
import { prisma } from "@/lib/prisma";
import { opportunityFor } from "@/lib/opportunities/catalog";
import { present } from "@/lib/opportunities/schema";
import { dataOf, permissionRequest, workflowOf } from "@/lib/opportunities/work";
import { SITE_URL } from "@/lib/urls";
import { PermissionForm } from "./PermissionForm";

export const metadata = { title: "Permission to publish", robots: { index: false, follow: false }, referrer: "no-referrer" };
export const dynamic = "force-dynamic";

/** A parent or guardian reads the work, then decides if it can be published. The link is private and only opens this one piece. */
export default async function PermissionPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, work = await permissionRequest(token);
  if (!work) notFound();
  const w = workflowOf(work), sent = await prisma.workVersion.findUniqueOrThrow({ where: { workId_version: { workId: work.id, version: work.version } } }), role = opportunityFor(work.activityId);
  const files = await prisma.workFile.findMany({ where: { workId: work.id }, select: { id: true, name: true, type: true } });
  return (
    <FormPage title="Permission to publish">
      <FormIntro>
        <p>Your child wrote a {w.noun} called <strong>{work.title}</strong> as a volunteer with {BRAND.name}. Because they&apos;re under 18, we need a parent or guardian&apos;s permission before we share it.</p>
        <p>If you agree, {BRAND.name} may publish it in free educational libraries{role ? `, including ${role.destination}` : ""}, under a Creative Commons Attribution license (CC BY 4.0). Anyone can then read, translate and adapt it for free, as long as they give credit. It will be credited to <strong>{work.credit}</strong>. A license like this can&apos;t be taken back from people who already have a copy.</p>
      </FormIntro>
      <FormSection heading="What your child wrote"><WorkView sections={present(w, dataOf(sent.data), ["student", "teacher"])} files={Object.fromEntries(files.map((f) => [f.id, { name: f.name, type: f.type, href: `/permission/${token}/files/${f.id}` }]))} /></FormSection>
      {work.guardianAt ? <FormSection heading="Thank you"><p>You gave permission for this version. If you change your mind, please email {BRAND.email}.</p></FormSection> : <PermissionForm token={token} version={work.version} />}
      <p className="srf-legal">{BRAND.legalLine} Read our <a href={`${SITE_URL}/privacy`}>privacy policy</a>.</p>
    </FormPage>
  );
}
