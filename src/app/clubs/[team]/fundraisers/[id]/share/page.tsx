import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardHeader, DashboardPage, SectionTitle } from "@omelora/sunrise";
import { captions } from "@/lib/clubs/captions";
import { causePhrase, clock, dollars } from "@/lib/clubs/domain";
import { findProject } from "@/lib/clubs/records";
import { publicPage } from "@/lib/urls";
import { loadFundraiser } from "../../load";
import { CopyText, Posters } from "./ShareTools";

export const dynamic = "force-dynamic";
export const metadata = { title: "Share your fundraiser" };

export default async function SharePage({ params }: { params: Promise<{ team: string; id: string }> }) {
  const { f, base } = await loadFundraiser(params);
  if (!f.slug || f.status !== "published") redirect(base);
  const project = await findProject(f.projectId), link = publicPage(f.slug);
  const fromCents = f.items.length ? Math.min(...f.items.map((i) => i.priceCents)) : null;
  const day = f.kind === "product" ? f.orderDeadline : f.eventDate;
  return (
    <DashboardPage width="lg">
      <p className="-mb-6 text-base"><Link className="font-medium text-link" href={base}>{f.title}</Link></p>
      <DashboardHeader title="Share it" description="Most people give because someone they know asked. Send the link to ten people first, then put up posters." />
      <section className="flex flex-col gap-3"><SectionTitle>Your link</SectionTitle><CopyText text={link} single /></section>
      <Posters slug={f.slug} accent={f.accent} photo={f.cover ? `/api/clubs/cover/${f.id}?v=${f.cover.updatedAt.getTime()}` : project?.imageUrl ? `/api/clubs/project-photo/${f.projectId}` : null} text={{
        title: f.title, body: `Every dollar after costs ${causePhrase(f.projectName)}.`, org: f.teamName, link, label: "Fundraiser",
        date: day ?? "", before: f.kind === "product" ? "Order by" : "", time: f.kind === "ticketed" && f.startTime ? clock(f.startTime) : "", where: f.kind === "ticketed" ? f.location ?? "" : "",
        price: fromCents ? (f.items.length > 1 ? `From ${dollars(fromCents)}` : dollars(fromCents)) : "", cta: f.kind === "ticketed" ? "Scan for tickets" : f.kind === "product" ? "Scan to order" : "Scan to give",
      }} />
      <section className="flex flex-col gap-6"><SectionTitle>Words to paste</SectionTitle>{captions({ ...f, fromCents, link }).map((c) => <CopyText key={c.label} label={c.label} text={c.text} />)}</section>
    </DashboardPage>
  );
}
