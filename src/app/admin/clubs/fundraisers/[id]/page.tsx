import Link from "next/link";
import { notFound } from "next/navigation";
import { DashboardHeader, DashboardPage, Figures, Notice, Row, Rows, SectionTitle, StatusBadge, Textarea, textLink } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { Preview } from "@/components/clubs/Preview";
import { requireStaff } from "@/lib/clubs/access";
import { ideaByKey } from "@/lib/clubs/catalog";
import { dollars, shortDate, STATUS_LABEL, type Status } from "@/lib/clubs/domain";
import { getFundraiser, getProfile, paysOnStripe, problemsWith, summary } from "@/lib/clubs/fundraisers";
import { findProject } from "@/lib/clubs/records";
import { publicPage } from "@/lib/urls";
import { cancelLive, review } from "../../actions";

export const dynamic = "force-dynamic";
const PHONES: Record<string, string> = { allowed: "Allowed", limited: "Sometimes", "not-allowed": "Not allowed" };

/** Anyone can make one of these, so it doesn't show that someone works at a school. */
const personal = (email: string) => /@(gmail|googlemail|yahoo|ymail|outlook|hotmail|live|msn|icloud|me|mac|aol|proton|protonmail|gmx)\./i.test(email);

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff();
  const f = await getFundraiser((await params).id);
  if (!f) notFound();
  const [profile, project, missing] = await Promise.all([getProfile(f.teamId), findProject(f.projectId), problemsWith(f)]);
  const { money } = summary(f), idea = ideaByKey(f.ideaKey);
  return (
    <>
      <DashboardPage width="lg">
        <DashboardHeader title={f.title} description={<><Link className={textLink} href={`/clubs/${f.teamId}`}>{f.teamName}</Link> for {f.projectName}</>} actions={<StatusBadge status={STATUS_LABEL[f.status as Status]} />} />
        {f.status === "in_review" ? <section className="rounded-3xl bg-muted p-6 sm:p-8">
          <h2 className="text-xl font-semibold tracking-tight">Check these first</h2>
          <ul className="mt-3 flex list-disc flex-col gap-1.5 pl-5 text-base">{idea?.approval ? <li>{idea.approval}</li> : null}<li>Every payment is online. Nothing in the text mentions cash, checks or a personal account.</li><li>The photo is theirs to use, and nobody in it would mind.</li>{f.kind !== "donation" ? <li>Prices cover any costs you&apos;ve approved.</li> : null}</ul>
          {missing.length ? <div className="mt-4"><Notice tone="warning">{missing.map((m) => m.message).join(" ")}</Notice></div> : null}
          <ActionForm className="mt-6" action={review.bind(null, f.id)}><Textarea label="Note to the club, if something needs to change" name="note" rows={3} maxLength={1500} /><div className="flex flex-wrap gap-3"><SubmitButton size="lg" name="decision" value="approve">Approve</SubmitButton><SubmitButton size="lg" variant="outline" name="decision" value="changes">Ask for changes</SubmitButton></div></ActionForm>
        </section> : null}
        {f.publishError && f.status === "approved" ? <Notice tone="warning">Publishing stopped: {f.publishError}. The club can press Publish again, and it will carry on from there.</Notice> : null}
        <section className="flex flex-col gap-3"><SectionTitle>About the club</SectionTitle><Rows>
          <Row title="School said yes to online payments" side={profile?.schoolPermission === "yes" ? "Yes" : "Not yet"} /><Row title="Phones at school" side={PHONES[profile?.phones ?? ""] ?? "Unknown"} />
          <Row title="Advisor" text={profile?.advisorEmail && personal(profile.advisorEmail) ? `${profile.advisorEmail}. That's a personal address, so check with the school that they advise this club.` : profile?.advisorEmail} side={profile?.advisorName ?? "None given"} />{profile?.advisorEmail ? <Row title="Advisor's answer" side={profile.advisorDecision === "yes" ? "Approved" : profile.advisorDecision === "no" ? "Said no" : "Waiting"} /> : null}{profile?.schoolType === "high-school" ? <Row title="Advisor approved this fundraiser" side={f.advisorOkAt ? shortDate(f.advisorOkAt) : profile.advisorApproval === "no" ? "Not needed" : "Not yet"} /> : null}{profile?.restrictions ? <Row title="School rules" text={profile.restrictions} /> : null}
          {profile?.policyAcceptedAt ? <Row title="Agreed to online payments" text={profile.policyAcceptedBy} side={shortDate(profile.policyAcceptedAt)} /> : null}
        </Rows></section>
        {f.costs.length ? <section className="flex flex-col gap-3"><SectionTitle>Event costs</SectionTitle><Rows>{f.costs.map((c) => <Row key={c.id} title={c.label} text={c.note} side={`${dollars(c.amountCents)} · ${c.status}`} />)}</Rows></section> : null}
        {f.publishedAt ? <section className="flex flex-col gap-4"><SectionTitle>Money</SectionTitle><Figures items={[{ label: "Collected", value: dollars(money.collected) }, { label: "Refunded", value: dollars(money.refunds) }, { label: "Fees", value: dollars(money.fees) }, { label: "Event costs", value: dollars(money.costs) }, { label: "In the bank", value: dollars(money.settled) }]} />
          <p className="text-base"><a className={textLink} href={publicPage(f.slug!)}>Public page</a> · <Link className={textLink} href={`/clubs/${f.teamId}/fundraisers/${f.id}/orders`}>Orders</Link></p></section> : null}
        {f.status === "published" ? <ActionForm className="items-start" confirm={paysOnStripe(f.kind) ? "Cancel this live fundraiser? New orders stop right away. Someone already on the payment page can still finish for up to 30 minutes. Refunds have to be made in Stripe." : "Cancel this live fundraiser? Payments stop right away. Refunds have to be made in Givebutter."} action={async () => { "use server"; return cancelLive(f.id); }}><SubmitButton variant="ghost">Cancel this fundraiser</SubmitButton></ActionForm> : null}
        <SectionTitle>What supporters see</SectionTitle>
      </DashboardPage>
      <Preview f={f} project={project} action={<p className="rounded-full bg-muted px-6 py-4 text-center text-lg font-medium text-muted-foreground">Checkout goes here</p>} />
    </>
  );
}
