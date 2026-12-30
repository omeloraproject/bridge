import { Suspense } from "react";
import Link from "next/link";
import { Button, Checkbox, DashboardHeader, DashboardPage, Input, Row, Rows, SectionTitle, Select, StatusBadge } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { memberships, staffPage } from "@/lib/clubs/access";
import { APPROVAL } from "@/lib/clubs/event-rules";
import { listEvents } from "@/lib/clubs/events";
import { dollars, KIND_LABEL, moneyFor, shortDate, STATUS_LABEL, STATUSES, type Kind, type Status } from "@/lib/clubs/domain";
import { allClubs, clubsNamed, links, openProjects, participationsOf, read } from "@/lib/clubs/records";
import { prisma } from "@/lib/prisma";
import { counts } from "@/lib/clubs/follow-up";
import { planFor, projectCards } from "@/lib/clubs/project-health";
import { pretendToday } from "@/lib/clubs/reminders";
import { Plan } from "@/components/clubs/Plan";
import { decide, decideCost, inviteClub } from "./actions";

export const dynamic = "force-dynamic";
const PAY: Record<string, string> = { yes: "School allows online payments", asking: "Still asking about online payments", no: "Can't take online payments" };
const words = (s: string) => new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !["club", "the", "school", "high", "university", "college", "key"].includes(w)));

export default async function StaffHome({ searchParams }: { searchParams: Promise<{ status?: string; find?: string; today?: string }> }) {
  const { status, find = "", today } = await searchParams, day = pretendToday(today ?? null);
  const [, cards, pending, fundraisers, costs, projects, leaders, history] = await Promise.all([staffPage(), projectCards(day),
    prisma.clubRegistration.findMany({ where: { status: "pending" }, orderBy: { verifiedAt: "asc" } }),
    prisma.clubFundraiser.findMany({ include: { payments: true }, orderBy: { updatedAt: "desc" } }),
    prisma.clubCost.findMany({ where: { status: { in: ["requested", "approved"] } }, include: { fundraiser: { select: { title: true, teamName: true } } }, orderBy: { createdAt: "asc" } }),
    openProjects(), memberships(), read("Teams History"),
  ]);
  // There are hundreds of clubs. Reading them all is only worth it to match a new sign-up or to search.
  const working = [...new Set([...leaders.map((l) => l.teamId), ...fundraisers.map((f) => f.teamId), ...history.flatMap((h) => links(h.fields.Team))])], q = find.trim().toLowerCase();
  const clubs = pending.length || q ? await allClubs() : await clubsNamed(working), listed = q ? clubs.filter((c) => `${c.name} ${c.location}`.toLowerCase().includes(q)).slice(0, 50) : clubs.filter((c) => working.includes(c.id));
  const review = fundraisers.filter((f) => f.status === "in_review").sort((a, b) => Number(a.submittedAt) - Number(b.submittedAt)), stuck = fundraisers.filter((f) => f.status === "approved" && f.publishError);
  const shown = fundraisers.filter((f) => !status || f.status === status);
  const likely = (name: string) => clubs.filter((c) => { const w = words(c.name); return [...words(name)].some((x) => w.has(x)); }).slice(0, 5);
  const titles = new Map((pending.some((r) => r.sharedEventId) ? await listEvents() : []).map((e) => [e.id, e.title]));
  const past = new Map(await Promise.all(pending.filter((r) => r.teamId).map(async (r) => [r.id, await participationsOf(r.teamId!)] as const)));
  const todo = pending.length + review.length + costs.length + stuck.length;

  return (
    <DashboardPage width="lg">
      <DashboardHeader title="To do" description={`${todo ? `${todo} ${todo === 1 ? "thing needs" : "things need"} you.` : "You're all caught up."}${projects[0]?.clubTarget ? ` ${fundraisers.filter((f) => f.projectId === projects[0].id && counts({ status: f.status, payments: f.payments.filter((p) => p.refundedCents < p.grossCents).length })).length} of ${projects[0].clubTarget} fundraisers finished.` : ""}`} />

      {pending.length ? <section className="flex flex-col gap-5"><SectionTitle>New sign-ups</SectionTitle>
        {pending.map((r) => {
          const known = r.teamId ? clubs.find((c) => c.id === r.teamId) : null, similar = known ? [] : likely(r.clubName), current = known ? leaders.filter((l) => l.teamId === known.id && l.as === "leader") : [];
          return <article key={r.id} className="rounded-2xl bg-muted p-5 sm:p-7">
            <h3 className="text-xl font-semibold tracking-tight">{r.clubName}</h3>
            <p className="mt-1 text-base text-muted-foreground">{r.name}, {r.position} · {r.email}<br />{r.schoolName} · {r.location} · {(r.sharedEventId ? APPROVAL : PAY)[r.onlinePayments]}{r.sharedEventId ? ` · Signing up for ${titles.get(r.sharedEventId) ?? "an event"}${r.advisorPlan ? r.advisorPlan === "yes" ? ", can bring an advisor" : ", not sure about an advisor" : ""}` : r.inGroupChat ? " · Says they joined the group chat" : " · Not in the group chat yet"}{r.verifiedAt ? ` · ${shortDate(r.verifiedAt)}` : ""}</p>
            {known ? <p className="mt-3 text-base">{past.get(r.id)?.length ? `Joined ${past.get(r.id)!.map((p) => p.project.name).join(", ")} before. ` : ""}{current.length ? `Current ${current.length === 1 ? "leader" : "leaders"}: ${current.map((l) => l.name).join(", ")}.` : "Nobody leads this club right now."}</p> : similar.length ? <p className="mt-3 text-base">We already know {similar.length === 1 ? "a club" : "clubs"} with a similar name. Check before you add a new one.</p> : null}
            <ActionForm className="mt-5" action={decide.bind(null, r.id)}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Select id={`team-${r.id}`} label="Which club is this?" name="teamId" defaultValue={known?.id ?? (similar.length ? "" : "new")}>
                  {similar.length ? <option value="">Pick one</option> : null}<option value="new">New club: {r.clubName}</option>
                  {[...(known ? [known] : similar), ...clubs.filter((c) => c.id !== known?.id && !similar.includes(c))].map((c) => <option key={c.id} value={c.id}>{c.name}{c.location ? `, ${c.location}` : ""}</option>)}
                </Select>
                <Input id={`note-${r.id}`} label="Note if you decline" name="note" maxLength={600} />
              </div>
              <Checkbox name="endOthers">They&apos;re replacing the club&apos;s current leaders</Checkbox>
              <div className="flex gap-3"><SubmitButton name="decision" value="approve">Let them in</SubmitButton><SubmitButton name="decision" value="decline" variant="ghost">Decline</SubmitButton></div>
            </ActionForm>
          </article>;
        })}
      </section> : null}

      {review.length ? <section className="flex flex-col gap-3"><SectionTitle>Fundraisers to review</SectionTitle><Rows>{review.map((f) => <Row key={f.id} link={Link} href={`/admin/clubs/fundraisers/${f.id}`} title={f.title} text={`${f.teamName} · ${KIND_LABEL[f.kind as Kind]}${f.eventDate ? ` · ${shortDate(f.eventDate)}` : ""}`} side={f.submittedAt ? `Sent ${shortDate(f.submittedAt)}` : "Review"} />)}</Rows></section> : null}
      {stuck.length ? <section className="flex flex-col gap-3"><SectionTitle>Couldn&apos;t publish</SectionTitle><Rows>{stuck.map((f) => <Row key={f.id} link={Link} href={`/admin/clubs/fundraisers/${f.id}`} title={f.title} text={f.publishError} side={f.teamName} />)}</Rows></section> : null}
      {costs.length ? <section className="flex flex-col gap-3"><div><SectionTitle>Event costs</SectionTitle><p className="mt-1 text-base text-muted-foreground">Approving doesn&apos;t send any money. Pay the venue yourself, then mark it paid.</p></div>
        <Rows>{costs.map((c) => <Row key={c.id} title={`${c.label}, ${dollars(c.amountCents)}`} text={<>{c.fundraiser.teamName}: {c.fundraiser.title}{c.note ? <span className="block break-words">{c.note}</span> : null}</>} side={<span className="flex gap-2">
          {c.status === "requested" ? <><Decide id={c.id} to="approved" label="Approve" /><Decide id={c.id} to="declined" label="Decline" /></> : <Decide id={c.id} to="paid" label="Mark paid" />}</span>} />)}</Rows></section> : null}

      <section id="plan" className="flex scroll-mt-6 flex-col gap-3"><div><SectionTitle>Your plan</SectionTitle><p className="mt-1 text-base text-muted-foreground">Every open project, in order. Each step opens the page where you do it.</p></div><Plan steps={planFor(cards, day)} /></section>

      <section className="flex flex-col gap-4"><div><SectionTitle>Invite a club</SectionTitle><p className="mt-1 text-base text-muted-foreground">Their first leader gets in right away with this link. No review needed.</p></div>
        <ActionForm action={inviteClub}><div className="grid gap-4 sm:grid-cols-3">
          <Suspense fallback={<Select label="A club we know" id="invite-team" disabled><option>Loading…</option></Select>}><KnownClubs /></Suspense>
          <Input label="Or a new club's name" name="name" id="invite-name" maxLength={160} />
          <Select label="Project" name="projectId">{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select>
        </div><div><SubmitButton variant="secondary" pending="Making it…">Make an invite link</SubmitButton></div></ActionForm></section>

      <section className="flex flex-col gap-4"><SectionTitle>All fundraisers</SectionTitle>
        <nav aria-label="Filter by status" className="flex flex-wrap gap-x-5 gap-y-2 text-base">{[["", "All"], ...STATUSES.map((s) => [s, STATUS_LABEL[s]])].map(([key, label]) => <Link key={key} aria-current={(status ?? "") === key ? "page" : undefined} className={(status ?? "") === key ? "font-semibold text-foreground" : "text-link"} href={key ? `?status=${key}` : "?"}>{label} {key ? fundraisers.filter((f) => f.status === key).length : fundraisers.length}</Link>)}</nav>
        {shown.length ? <Rows>{shown.map((f) => <Row key={f.id} link={Link} href={`/admin/clubs/fundraisers/${f.id}`} title={f.title} text={`${f.teamName} · ${dollars(moneyFor(f.payments).collected)} of ${dollars(f.goalCents)}`} side={<StatusBadge status={STATUS_LABEL[f.status as Status]} />} />)}</Rows> : <p className="text-base text-muted-foreground">None right now.</p>}
      </section>

      <section className="flex flex-col gap-3"><SectionTitle>Clubs</SectionTitle>
        <form className="flex items-end gap-3"><div className="min-w-0 flex-1 sm:max-w-sm"><Input label="Find any club" name="find" id="find-club" type="search" defaultValue={find} /></div><Button type="submit" variant="secondary">Search</Button></form>
        <p className="text-base text-muted-foreground">{q ? `${listed.length === 50 ? "The first 50" : listed.length} ${listed.length === 1 ? "match" : "matches"} for "${find.trim()}".` : "Clubs that have joined a project. Search to find the rest."}</p>
        <Rows>{listed.map((c) => { const own = leaders.filter((l) => l.teamId === c.id && l.as === "leader"); return <Row key={c.id} link={Link} href={`/clubs/${c.id}`} title={c.name} text={[c.location, own.map((l) => l.name).join(", ") || "No leader"].filter(Boolean).join(" · ")} side={fundraisers.some((f) => f.teamId === c.id && f.status === "published") ? "Live now" : undefined} />; })}</Rows></section>
    </DashboardPage>
  );
}

/** Every club, so it loads after the rest of the page. */
async function KnownClubs() {
  return <Select label="A club we know" name="teamId" id="invite-team" defaultValue=""><option value="">New club</option>{(await allClubs()).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>;
}

function Decide({ id, to, label }: { id: string; to: "approved" | "declined" | "paid"; label: string }) {
  return <ActionForm action={async () => { "use server"; return decideCost(id, to); }}><SubmitButton size="sm" variant={to === "declined" ? "ghost" : "secondary"} pending="…">{label}</SubmitButton></ActionForm>;
}
