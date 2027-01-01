import Link from "next/link";
import { redirect } from "next/navigation";
import { BRAND, DashboardHeader, DashboardPage, fundraiserColor, SectionTitle } from "@omelora/sunrise";
import { captions } from "@/lib/clubs/captions";
import { causePhrase, clock, dollars, longDate } from "@/lib/clubs/domain";
import { findProject } from "@/lib/clubs/records";
import { publicPage } from "@/lib/urls";
import { loadFundraiser } from "../../load";
import { getProfile } from "@/lib/clubs/fundraisers";
import { CopyText } from "@/components/clubs/CopyText";
import { FirstTen, Posters } from "./ShareTools";

export const dynamic = "force-dynamic";
export const metadata = { title: "Share your fundraiser" };

export default async function SharePage({ params }: { params: Promise<{ team: string; id: string }> }) {
  const { f, base } = await loadFundraiser(params);
  if (!f.slug || f.status !== "published") redirect(base);
  const [project, profile] = await Promise.all([findProject(f.projectId), getProfile(f.teamId)]), words = captions({ ...f, fromCents: f.items.length ? Math.min(...f.items.map((i) => i.priceCents)) : null, link: publicPage(f.slug) }), link = publicPage(f.slug);
  const fromCents = f.items.length ? Math.min(...f.items.map((i) => i.priceCents)) : null;
  const day = f.kind === "product" ? f.orderDeadline : f.eventDate;
  return (
    <DashboardPage width="lg">
      <p className="-mb-6 text-base"><Link className="font-medium text-link" href={base}>{f.title}</Link></p>
      <DashboardHeader title="Share it" description="Most people give because someone they know asked them to. Start by sending your link to ten people, then put up posters." />
      <section className="flex flex-col gap-3"><SectionTitle>Your link</SectionTitle><CopyText text={link} single /></section>
      <FirstTen id={f.id} highSchool={profile?.schoolType === "high-school"} sells={f.kind !== "donation"} text={words.find((w) => /Friends|Group chat/.test(w.label))!.text} />
      <Posters slug={f.slug} data={{
        title: f.title, club: f.teamName, color: fundraiserColor(f.accent), link, brand: BRAND.name,
        photo: f.cover ? `/api/clubs/cover/${f.id}?v=${f.cover.updatedAt.getTime()}` : null, projectPhoto: project?.imageUrl ? `/api/clubs/project-photo/${f.projectId}` : null,
        when: day ? `${f.kind === "product" ? "Order by " : f.kind === "donation" ? "Donate by " : ""}${longDate(day)}${f.kind === "ticketed" && f.startTime ? `, ${clock(f.startTime)}` : ""}` : "", where: f.kind === "ticketed" ? f.location ?? "" : "",
        price: fromCents ? (f.items.length > 1 ? `From ${dollars(fromCents)}` : dollars(fromCents)) : "", action: f.kind === "ticketed" ? "Scan for tickets" : f.kind === "product" ? "Scan to order" : "Scan to donate", cause: causePhrase(f.projectName),
      }} />
      <section className="flex flex-col gap-6"><SectionTitle>Ready-to-use captions</SectionTitle>{words.map((c) => <CopyText key={c.label} label={c.label} text={c.text} />)}</section>
    </DashboardPage>
  );
}
