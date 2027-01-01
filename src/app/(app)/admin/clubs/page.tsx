import Link from "next/link";
import { buttonClasses, Checkbox, DashboardPage, Row, SectionTitle, Textarea, textLink } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { ClubChoice } from "@/components/clubs/ClubChoice";
import { Facts } from "@/components/clubs/Facts";
import { OpenRow } from "@/components/clubs/OpenRow";
import { Plan } from "@/components/clubs/Plan";
import { TabTitle } from "@/components/clubs/TabTitle";
import { memberships, staffPage } from "@/lib/clubs/access";
import { dollars, KIND_LABEL, longDate, shortDate, type Kind } from "@/lib/clubs/domain";
import { APPROVAL } from "@/lib/clubs/event-rules";
import { eventBoard, findEvent, listEvents } from "@/lib/clubs/events";
import { daysBetween } from "@/lib/clubs/follow-up";
import { upNext, upNextTitle } from "@/lib/clubs/plan";
import { planFor, projectCards, sharedFundraisers } from "@/lib/clubs/project-health";
import { allClubs, clubsNamed, participationsOf } from "@/lib/clubs/records";
import { pretendToday } from "@/lib/clubs/reminders";
import { staffTodo } from "@/lib/clubs/todo";
import { prisma } from "@/lib/prisma";
import { decide, decideCost } from "./actions";

export const dynamic = "force-dynamic";
const PAY: Record<string, string> = { yes: "School allows online payments", asking: "Online payment approval in progress", no: "School doesn't allow online payments" };
const words = (s: string) => new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !["club", "the", "school", "high", "university", "college", "key"].includes(w)));

/** Everything waiting on staff as one list, then each Fundraiser we're running, then the plan. */
export default async function ToDoPage({ searchParams }: { searchParams: Promise<{ today?: string; plan?: string }> }) {
  const { today, plan } = await searchParams, day = pretendToday(today ?? null);
  const [, cards, shared, { registrations, fundraisers, costs, ask, quiet, photos, count: todo }] = await Promise.all([staffPage(), projectCards(day), sharedFundraisers(), staffTodo(day)]);
  // Clubs in each one that you'd want to message today, by the same rule as its own page.
  const follow = await Promise.all(shared.map(async (x) => { const e = x.status === "open" && x.eventDate >= day ? await findEvent(x.slug) : null; return e ? (await eventBoard(e, day)).clubs.filter((c) => c.trouble).length : 0; }));
  const steps = planFor(cards, day, shared), now = upNext(steps, day), later = steps.filter((x) => !now.includes(x));

  return (
    <DashboardPage width="lg">
      <TabTitle>To do</TabTitle>

      {todo ? <ul className="sr-rows">
        {registrations.length ? <Registrations rows={registrations} /> : null}
        {fundraisers.map((f) => <Row key={f.id} link={Link} href={`/admin/clubs/fundraisers/${f.id}`} title={f.title} text={f.status === "approved" ? <>Publishing stopped: {f.publishError}</> : <Facts items={["Fundraiser to review", f.teamName, KIND_LABEL[f.kind as Kind], f.eventDate && shortDate(f.eventDate)]} />} side={f.status === "in_review" && f.submittedAt ? shortDate(f.submittedAt) : null} />)}
        {costs.map((c) => { const asked = c.status === "requested"; return <li key={c.id}><OpenRow title={`${c.label}, ${dollars(c.amountCents)}`} text={<Facts items={[asked ? "Expense to review" : "Expense to pay", c.fundraiser.teamName]} />} side={shortDate(c.createdAt)}>
          <p className="max-w-[70ch] break-words">{c.fundraiser.title}{c.note ? `: ${c.note}` : ""}</p>
          <p className="max-w-[70ch] text-muted-foreground">{asked ? "Approving an expense doesn't send a payment. It moves to your list to pay." : "Please pay the venue or vendor directly, then mark it as paid here."}</p>
          <div className="flex gap-3">{asked ? <><Decide id={c.id} to="approved" label="Approve" /><Decide id={c.id} to="declined" label="Decline" /></> : <Decide id={c.id} to="paid" label="Mark as paid" />}</div>
        </OpenRow></li>; })}
        {ask.flatMap(({ card, clubs }) => {
          const list = `/admin/clubs/track?project=${card.project.id}`;
          // A few are listed one by one, and each opens its own row. More than that share a line.
          return clubs.length > 3 ? [<Row key={card.project.id} link={Link} href={list} title={`Contact ${clubs.length} clubs about their results`} text={card.project.name} />]
            : clubs.map((c) => <Row key={c.participationId} link={Link} href={`${list}&club=${c.teamId}#club-${c.teamId}`} title={`Contact ${c.name}`} text={<Facts items={[c.line, card.project.name]} />} />);
        })}
        {photos.map((e) => <Row key={e.slug} link={Link} href={`/admin/clubs/events/${e.slug}#photos`} title={`${e.clubs} ${e.clubs === 1 ? "club hasn't" : "clubs haven't"} sent photos`} text={e.title} />)}
        {quiet ? <Row link={Link} href="/admin/clubs/links" title={`Follow up with ${quiet} invited ${quiet === 1 ? "club" : "clubs"}`} text="Their links were sent at least a week ago, and they haven't joined." /> : null}
      </ul> : null}

      {shared.map((e, i) => <Standing key={e.slug} e={e} follow={follow[i]} day={day} />)}
      {shared.length ? null : <section className="flex flex-col gap-3"><SectionTitle>No fundraiser is planned yet</SectionTitle><p className="max-w-[60ch] text-base text-muted-foreground">Set a date and a venue, and each club that joins gets its own Team Fundraiser in it.</p><p><Link className={buttonClasses({})} href="/admin/clubs/events/new">New fundraiser</Link></p></section>}

      {steps.length ? <section id="plan" className="flex scroll-mt-6 flex-col gap-2">
        <SectionTitle>{upNextTitle(now)}</SectionTitle>
        <Plan steps={now} />
        {later.length ? <details open={plan === "all"}><summary className="w-fit cursor-pointer py-2 text-base font-medium text-link">View the full plan</summary><div className="mt-2 border-t border-border"><Plan steps={later} /></div></details> : null}
      </section> : null}
    </DashboardPage>
  );
}

/** The four things one Fundraiser needs, with how many are at each. They all open its page, where you do the work. Once its day has passed, it only needs finishing. */
function Standing({ e, follow, day }: { e: Awaited<ReturnType<typeof sharedFundraisers>>[number]; follow: number; day: string }) {
  const href = `/admin/clubs/events/${e.slug}`, days = daysBetween(day, e.eventDate), clubs = (n: number) => (n === 1 ? "club" : "clubs"), aim = e.minTickets ?? e.target ?? e.goal * e.clubs;
  return (
    <section className="flex flex-col gap-4"><div><SectionTitle>{e.title}</SectionTitle><p className="mt-1 text-base text-muted-foreground">{longDate(e.eventDate)}{days > 0 ? `, ${days === 1 ? "tomorrow" : `in ${days} days`}` : days === 0 ? ", today" : `, ${days === -1 ? "yesterday" : `${-days} days ago`}`}</p></div>
      {e.status === "draft" ? <p className="text-base">Clubs can&apos;t join yet. <Link className={textLink} href={href}>Complete the details and open registration</Link></p>
        : days < 0 ? <><p className="max-w-[60ch] text-base">{e.clubs} {clubs(e.clubs)} sold {e.sold} {e.sold === 1 ? "ticket" : "tickets"}, and {e.reached || "none"} reached the goal of {e.goal}. Once the photos are in, please finish the fundraiser to close every club&apos;s page.</p><p><Link className={buttonClasses({})} href={href}>Finish the fundraiser</Link></p></> : <ul className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 lg:grid-cols-4">{[
        { title: "Invite clubs", n: e.clubs, text: `${clubs(e.clubs)} joined` },
        { title: "Follow up", n: follow, text: `${clubs(follow)} to message` },
        { title: "Sell tickets", n: e.sold, text: aim ? `sold, of ${aim} ${e.minTickets ? "needed" : "to aim for"}` : "sold" },
        { title: "Team Fundraisers", n: e.reached, text: `of ${e.clubs} at ${e.goal} tickets` },
      ].map((x) => <li key={x.title} className="bg-background"><Link href={href} className="flex h-full flex-col p-5 text-base hover:bg-muted">
        <span className="font-semibold">{x.title}</span><span className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">{x.n}</span><span className="mt-1 text-muted-foreground">{x.text}</span></Link></li>)}</ul>}
    </section>
  );
}

type Registration = Awaited<ReturnType<typeof prisma.clubRegistration.findMany>>[number];
async function Registrations({ rows }: { rows: Registration[] }) {
  const [clubs, named, leaders, events, before] = await Promise.all([allClubs(), clubsNamed(rows.flatMap((r) => r.teamId ?? [])), memberships(), rows.some((r) => r.sharedEventId) ? listEvents() : [],
    Promise.all(rows.map((r) => (r.teamId ? participationsOf(r.teamId) : [])))]);
  return rows.map((r, i) => {
    const known = named.find((c) => c.id === r.teamId) ?? null, similar = known ? [] : clubs.filter((c) => { const w = words(c.name); return [...words(r.clubName)].some((x) => w.has(x)); }).slice(0, 5);
    const current = known ? leaders.filter((l) => l.teamId === known.id && l.as === "leader") : [], event = events.find((e) => e.id === r.sharedEventId)?.title;
    return <li key={r.id}><OpenRow title={r.clubName} text={<Facts items={[event ? `Registering for ${event}` : "New registration", `${r.name}, ${r.position}`]} />} side={r.verifiedAt ? shortDate(r.verifiedAt) : null}>
      <dl className="grid gap-x-8 gap-y-3 sm:grid-cols-2">{([["Email", r.email], ["School", [r.schoolName, r.location].filter(Boolean).join(", ")], ["School approval", (r.sharedEventId ? APPROVAL : PAY)[r.onlinePayments]],
        r.sharedEventId ? ["Advisor", r.advisorPlan ? (r.advisorPlan === "yes" ? "Has an advisor available" : "Not sure about an advisor") : ""] : ["Group chat", r.inGroupChat ? "Joined" : "Not joined yet"],
        ["Current leader", known ? current.map((l) => l.name).join(", ") || "None" : ""], ["Earlier projects", before[i].map((p) => p.project.name).join(", ")]] as const)
        .map(([label, value]) => value ? <div key={label} className="min-w-0"><dt className="text-muted-foreground">{label}</dt><dd className="break-words">{value}</dd></div> : null)}</dl>
      <ActionForm action={decide.bind(null, r.id)}>
        {similar.length ? <p>We already know {similar.length === 1 ? "a club" : "clubs"} with a similar name, so please check before adding a new one.</p> : null}
        <ClubChoice id={r.id} name={r.clubName} known={known} similar={similar} clubs={clubs} />
        {current.length ? <Checkbox name="endOthers">Replace the club&apos;s current {current.length === 1 ? "leader" : "leaders"}</Checkbox> : null}
        <div><SubmitButton name="decision" value="approve" pending="Approving…">Approve</SubmitButton></div>
        <details><summary className="w-fit cursor-pointer font-medium text-link">Decline instead</summary><div className="mt-4 flex max-w-xl flex-col items-start gap-4">
          <div className="w-full"><Textarea id={`note-${r.id}`} label="Note to include in our email (optional)" name="note" rows={2} maxLength={600} /></div>
          <SubmitButton name="decision" value="decline" variant="outline" pending="Declining…">Decline</SubmitButton></div></details>
      </ActionForm>
    </OpenRow></li>;
  });
}

function Decide({ id, to, label }: { id: string; to: "approved" | "declined" | "paid"; label: string }) {
  return <ActionForm action={async () => { "use server"; return decideCost(id, to); }}><SubmitButton size="sm" variant={to === "declined" ? "ghost" : "primary"}>{label}</SubmitButton></ActionForm>;
}
