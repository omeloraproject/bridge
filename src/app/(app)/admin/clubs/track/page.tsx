import Form from "next/form";
import Link from "next/link";
import { Button, DashboardPage, Figures, Input, ProgressBar, Row, Rows, SectionTitle, textLink } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { ClosingClubs } from "@/components/clubs/ClosingClubs";
import { Facts } from "@/components/clubs/Facts";
import { Filtered } from "@/components/clubs/Filtered";
import { OpenRow } from "@/components/clubs/OpenRow";
import { CopyText } from "@/components/clubs/CopyText";
import { TabTitle } from "@/components/clubs/TabTitle";
import { staffPage } from "@/lib/clubs/access";
import { askingRound, daysFor, daysText, inDays, roundsFor, stillNeeds } from "@/lib/clubs/commit";
import { dollars, longDate, shortDate } from "@/lib/clubs/domain";
import { addDays, CHECK_BACK, COUNTS_AT, counts, shortBy, daysBetween, directMessage, position, STAGE_LABEL } from "@/lib/clubs/follow-up";
import { isActive, projectCards, type ProjectCard } from "@/lib/clubs/project-health";
import { allClubs } from "@/lib/clubs/records";
import { dueFor, needsHelp, pretendToday, seasonOf, targetFor } from "@/lib/clubs/reminders";
import { BRIDGE_URL } from "@/lib/urls";
import { markCall, markContact, remindNow } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Clubs" };

const SHOW = [["", "All"], ["stuck", "Needs follow-up"], ["open", "Not committed"], ["no-call", "No call yet"], ["yes", "Awaiting school approval"], ["ready", "Getting ready"], ["live", "Live"], ["finished", "Finished"]] as const;

export default async function TrackPage({ searchParams }: { searchParams: Promise<{ show?: string; project?: string; find?: string; club?: string; today?: string }> }) {
  const { show = "", project = "", find = "", club, today: pretend } = await searchParams, day = pretendToday(pretend ?? null);
  const [, cards] = await Promise.all([staffPage(), projectCards(day)]), search = <FindClub find={find} project={project} />;
  const active = cards.filter((c) => isActive(c.project) || c.owing.some((x) => !x.settled) || (c.owing.length && c.project.id === project)).sort((a, b) => b.rounds.length - a.rounds.length || Number(b.project.open) - Number(a.project.open)), here = active.find((c) => c.project.id === project) ?? active[0];
  const tabs = active.length > 1 ? <nav aria-label="Project" className="flex flex-col gap-2 text-base sm:flex-row sm:flex-wrap sm:gap-x-6">{active.map((c) => <Link key={c.project.id} aria-current={c === here ? "page" : undefined} className={c === here ? "font-semibold text-foreground" : "text-link"} scroll={false} href={`?project=${c.project.id}`}>{c.project.name}</Link>)}</nav> : null;
  const s = here && isActive(here.project) ? await seasonOf(here.project.id) : null, settling = here && (here.closing.length || here.owing.length) ? <Settling card={here} day={day} club={club} /> : null;
  // Clubs settling up are listed on their own, so the rest are the ones that joined since.
  const fresh = s?.clubs.filter((t) => t.state.fundraisers.length || !here!.closing.some((c) => c.teamId === t.state.teamId)) ?? [];
  if (settling && !fresh.length) return <DashboardPage width="lg"><TabTitle>Clubs</TabTitle>{search}{tabs}{settling}</DashboardPage>;
  if (!s || !here) return <DashboardPage width="lg"><TabTitle>Clubs</TabTitle><p className="text-base text-muted-foreground">Clubs will appear here once a project is open for registration.</p>{search}</DashboardPage>;
  const all = fresh.map((t) => { const p = position(t.state, day); return { t, p, days: Math.max(0, daysBetween(p.since, day)), stuck: needsHelp(t, p, day), done: t.state.fundraisers.filter(counts).length + Number(!!t.state.older) }; });
  const finished = all.reduce((n, x) => n + x.done, 0), goal = targetFor(s.project), left = Math.max(0, daysBetween(day, s.project.end)), need = Math.max(0, goal - finished);
  const dates = daysFor(s.project), rounds = here.rounds.length ? roundsFor(s.project) : [], committed = all.reduce((n, x) => n + x.t.commitment.count, 0), months = askingRound(rounds, day)?.name ?? "";
  const tests: Record<string, (x: (typeof all)[number]) => boolean> = {
    open: (x) => !x.t.commitment.count && !x.done, stuck: (x) => x.stuck, yes: (x) => x.p.stage === "with-advisor" || x.p.stage === "with-school", "no-call": (x) => !x.t.calledOn && !x.t.state.fundraisers.some((f) => f.publishedOn),
    ready: (x) => !["live", "to-close", "finished"].includes(x.p.stage), live: (x) => x.p.stage === "live" || x.p.stage === "to-close", finished: (x) => x.done > 0,
  };
  const sorted = [...all].sort((a, b) => Number(b.stuck) - Number(a.stuck) || b.days - a.days);
  return (
    <DashboardPage width="lg">
      <TabTitle>Clubs</TabTitle>
      {search}
      {tabs}
      {settling}
      {settling ? <SectionTitle>Clubs in the next fundraiser</SectionTitle> : null}
      <section className="flex flex-col gap-5">
        <Figures large items={[{ label: rounds.length ? `Committed, of ${goal}` : "Committed", value: String(committed) }, { label: "Finished", value: String(finished) }, { label: "Clubs signed up", value: String(all.length) }, { label: "Collected", value: dollars(all.reduce((n, x) => n + x.t.collectedCents, 0)) }]} />
        {rounds.length ? <ProgressBar value={Math.min(committed, goal)} max={goal} label={`${committed} of ${goal} fundraisers committed`} /> : null}
        {rounds.length ? <ul className="flex flex-col gap-1 text-base">{rounds.map((r) => {
          const n = all.reduce((sum, x) => sum + x.t.commitment.dates.filter((d) => inDays(d, [r])).length, 0), more = Math.max(0, r.target - n), wait = daysBetween(day, r.by);
          return <li key={r.name}><strong className="font-medium">{r.name}: {n} of {r.target} committed.</strong>{more && wait >= 0 ? ` ${more} more by ${longDate(r.by)}${wait >= 7 ? `, about ${Math.ceil(more / (wait / 7))} a week` : ""}.` : ""}</li>;
        })}</ul> : null}
        {s.pending ? <p className="text-base"><Link className={textLink} href="/admin/clubs">{s.pending} new {s.pending === 1 ? "registration is" : "registrations are"} awaiting approval</Link></p> : null}
        <details className="text-base"><summary className="w-fit cursor-pointer font-medium text-link">What counts as committed or finished</summary><div className="mt-3 flex max-w-[70ch] flex-col gap-3 text-muted-foreground"><p>A Team Fundraiser is a club&apos;s share of a fundraiser we run. It&apos;s committed once the club has joined and has the approvals it needs, and it counts as finished once the club has reached its ticket goal and we&apos;ve closed the fundraiser.</p><p>A solo fundraiser is committed once it has a leader, an idea, {dates.length ? `a date from ${daysText(dates)}` : "a date"} and a submitted page. High school clubs also need advisor approval.</p><p>It counts as finished when its page is closed and at least {COUNTS_AT} people have paid.{rounds.length && need && left >= 7 ? ` To reach ${goal}, about ${Math.ceil(need / (left / 7))} need to finish each week.` : ""}{s.reported ? ` ${s.reported} ${s.reported === 1 ? "was" : "were"} run on our previous site and reported by the club.` : ""}</p></div></details>
      </section>

      <Filtered label="Show" start={SHOW.some(([key]) => key === show) ? show : ""} empty="No clubs have joined yet." choices={SHOW.map(([key, label]) => ({ key, label }))}
        items={sorted.map((x) => {
          const { t, p, days, stuck, done } = x;
          const c = t.state, m = directMessage(c, p, { first: t.leaders[0]?.name.split(" ")[0] ?? "", date: t.commitment.date, months: months || "first", welcomed: !!t.contactedOn }), last = t.reminders.map((r) => r.on).sort().pop(), next = dueFor(t, day), f = p.fundraiser;
          return { id: c.teamId, in: Object.keys(tests).filter((key) => tests[key](x)), row: <OpenRow title={c.name} text={<><Facts items={[f && p.stage === "finished" && !done ? shortBy(f) : STAGE_LABEL[p.stage] + (p.stage !== "finished" && days ? ` for ${days} ${days === 1 ? "day" : "days"}` : ""), f?.title, f && (p.stage === "live" || p.stage === "finished") ? `${dollars(f.collectedCents)} of ${dollars(f.goalCents)}` : ""]} />{done ? null : <span className="block">{t.commitment.count ? `Committed for ${longDate(t.commitment.date!)}` : `${t.commitment.date ? `Scheduled for ${longDate(t.commitment.date)}. ` : ""}Still needs ${stillNeeds(t.commitment.steps) || "advisor approval"}`}</span>}</>} side={stuck ? <strong className="font-semibold text-foreground">{p.waitingOn === "us" ? "Needs your attention" : "Stuck"}</strong> : done ? `${done} finished` : null}>
              <p className="max-w-[70ch] text-muted-foreground">{t.leaders.length ? t.leaders.map((l) => `${l.name}, ${l.email}`).join("; ") : "This club doesn't currently have a leader"}{c.advisorEmail ? <><br />Advisor: {t.advisorName ? `${t.advisorName}, ` : ""}{c.advisorEmail}{c.advisorDecision === "yes" ? ", approved" : c.advisorDecision === "no" ? ", declined" : ", hasn't responded"}</> : null}<Facts items={[t.calledOn ? `Had a kickoff call ${shortDate(t.calledOn)}` : "No kickoff call yet", t.inChat ? "In the group chat" : "Hasn't confirmed joining the group chat", c.remindersOff ? "Reminders are off" : last ? `Last reminder ${shortDate(last)}` : "No reminders yet", next.length ? "Next reminder goes out today" : ""]} />{t.contactedOn ? <>You messaged them {shortDate(t.contactedOn)}. Check back {shortDate(addDays(t.contactedOn, CHECK_BACK))}.</> : null}{c.highSchool ? <><br />This is a high school club, so please include a second adult or their advisor when you message them.</> : null}</p>
              {p.waitingOn === "us" && f ? <p><Link className={textLink} href={`/admin/clubs/fundraisers/${f.id}`}>Review {f.title}</Link></p> : <CopyText label="Message to send" text={`${m.text} ${BRIDGE_URL}${m.path}`} />}
              <div className="flex flex-wrap items-start gap-3">
                {p.waitingOn === "us" ? null : <ActionForm action={remindNow.bind(null, c.teamId, null)}><SubmitButton size="sm" variant="secondary" pending="Sending…">{p.stage === "with-advisor" ? "Email their advisor" : "Email them"}</SubmitButton></ActionForm>}
                {p.waitingOn === "us" ? null : <ActionForm action={markContact.bind(null, c.teamId, t.contactedOn !== day)}><SubmitButton size="sm" variant="outline" pending={t.contactedOn === day ? "Mark as contacted" : "Mark as not contacted"}>{t.contactedOn === day ? "Mark as not contacted" : "Mark as contacted"}</SubmitButton></ActionForm>}
                <ActionForm action={markCall.bind(null, t.participationId, !t.calledOn)}><SubmitButton size="sm" variant="outline" pending={t.calledOn ? "Had their kickoff call" : "Undo the call"}>{t.calledOn ? "Undo the call" : "Had their kickoff call"}</SubmitButton></ActionForm>
                <Link className={`${textLink} py-2`} href={`/clubs/${c.teamId}`}>Open the club</Link>
              </div>
          </OpenRow> };
        })} />
    </DashboardPage>
  );
}

/** Clubs from earlier fundraisers, and what each still owes. */
function Settling({ card, day, club }: { card: ProjectCard; day: string; club?: string }) {
  const clubs = card.closing.length ? card.closing : card.owing, settled = clubs.filter((c) => c.settled).length, total = clubs.length;
  return (
    <>
      <section className="flex flex-col gap-5">
        <Figures large items={[{ label: `Settled, of ${total}`, value: String(settled) }, { label: "Raised", value: dollars(card.raisedCents) }, { label: "Reported, not received", value: dollars(card.reportedCents) }, { label: "Clubs to contact", value: String(clubs.filter((c) => !c.settled && !(c.contactedOn && c.on > day)).length) }]} />
        <ProgressBar value={settled} max={total} label={`${settled} of ${total} clubs settled`} />
        <p className="max-w-[70ch] text-base text-muted-foreground">A club is settled once its proceeds have been received. After you message a club, it will reappear {CHECK_BACK} days later if it still needs follow-up.</p>
      </section>
      <ClosingClubs clubs={clubs} day={day} open={club} />
    </>
  );
}

/** Any club we know about, including ones that haven't joined a project. */
async function FindClub({ find, project }: { find: string; project: string }) {
  const q = find.trim().toLowerCase(), found = q ? (await allClubs()).filter((c) => `${c.name} ${c.location}`.toLowerCase().includes(q)) : [];
  return (
    <section aria-label="Find a club" className="flex flex-col gap-4">
      <Form action="/admin/clubs/track" scroll={false} className="flex items-end gap-3">{project ? <input type="hidden" name="project" value={project} /> : null}<div className="min-w-0 flex-1 sm:max-w-sm"><Input label="Find a club by name or city" name="find" id="find-club" type="search" defaultValue={find} /></div><Button type="submit" variant="outline">Search</Button></Form>
      {q ? <><p role="status" className="text-base text-muted-foreground">{found.length > 50 ? "The first 50 matches" : `${found.length} ${found.length === 1 ? "match" : "matches"}`} for &ldquo;{find.trim()}&rdquo;</p>
        {found.length ? <Rows>{found.slice(0, 50).map((c) => <Row key={c.id} link={Link} href={`/clubs/${c.id}`} title={c.name} text={c.location} />)}</Rows> : null}</> : null}
    </section>
  );
}
