import type { ReactNode } from "react";
import { describeFundraiser, FundraiserPage } from "@omelora/sunrise";
import { BRAND } from "@omelora/sunrise/brand";
import type { getFundraiser } from "@/lib/clubs/fundraisers";
import { summary } from "@/lib/clubs/fundraisers";
import type { Project } from "@/lib/clubs/records";
import { SITE_URL } from "@/lib/urls";

type Saved = NonNullable<Awaited<ReturnType<typeof getFundraiser>>>;

/** The real public page, drawn from the draft. Nobody can pay from here. */
export function Preview({ f, project, action }: { f: Saved; project: Project | null; action: ReactNode }) {
  const { money, sold } = summary(f);
  const cover = f.cover ? { src: `/api/clubs/cover/${f.id}?v=${f.cover.updatedAt.getTime()}`, alt: `${f.teamName}'s photo` } : project?.imageUrl ? { src: project.imageUrl, alt: "" } : null;
  return <FundraiserPage {...describeFundraiser({ ...f, contactEmail: BRAND.email, collectedCents: money.collected, supporters: f.payments.length, items: f.items.map((i) => ({ ...i, sold: sold.get(i.id) ?? 0 })) })} cover={cover} action={action}
    project={{ name: f.projectName, summary: project?.summary ?? "", href: project?.slug ? `${SITE_URL}/projects/${project.slug}` : undefined }} />;
}
