import Link from "next/link";
import { DashboardHeader, DashboardPage, Figures, ProgressBar, textLink } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { ClosingClubs } from "@/components/clubs/ClosingClubs";
import { CopyText } from "@/app/clubs/[team]/fundraisers/[id]/share/ShareTools";
import { staffPage } from "@/lib/clubs/access";
import { askingRound, daysFor, daysText, inDays, roundsFor, stillNeeds } from "@/lib/clubs/commit";
import { dollars, longDate, shortDate } from "@/lib/clubs/domain";
import { addDays, CHECK_BACK, COUNTS_AT, counts, daysBetween, directMessage, position, STAGE_LABEL } from "@/lib/clubs/follow-up";
import { isActive, projectCards } from "@/lib/clubs/project-health";
import { dueFor, needsHelp, pretendToday, season, targetFor } from "@/lib/clubs/reminders";
import { BRIDGE_URL } from "@/lib/urls";
import { markCall, markContact, remindNow } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Track clubs" };

const SHOW = { "": "Everyone", open: "Not committed", committed: "Committed", stuck: "Stuck", us: "Waiting on us", yes: "Waiting on a school's yes", "no-call": "No call yet", live: "Live", finished: "Finished" } as const;

export default async function TrackPage({ searchParams }: { searchParams: Promise<{ show?: string; project?: string; today?: string }> }) {
  const { show = "", project = "", today: pretend } = await searchParams, day = pretendToday(pretend ?? null);
  const [, s, cards] = await Promise.all([staffPage(), season(), projectCards(day)]);
  const active = cards.filter((c) => isActive(c.project)).sort((a, b) => Number(b.project.open) - Number(a.project.open)), here = active.find((c) => c.project.id === project) ?? active[0];
  const tabs = active.length > 1 ? <nav aria-label="Project" className="flex flex-col gap-2 text-base sm:flex-row sm:flex-wrap sm:gap-x-6">{active.map((c) => <Link key={c.project.id} aria-current={c === here ? "page" : undefined} className={c === here ? "font-semibold text-foreground" : "text-link"} href={`?project=${c.project.id}`}>{c.project.name}</Link>)}</nav> : null;
  if (here && here.closing.length) {
    const settled = here.closing.filter((c) => c.settled).length, left = here.closing.filter((c) => !c.settled);
    return (
      <DashboardPage width="lg">
        <DashboardHeader title="Track clubs" description={here.reason} />
        {tabs}
        <section className="flex flex-col gap-5">
          <Figures large items={[{ label: `Settled, of ${here.closing.length}`, value: String(settled) }, { label: "Raised", value: dollars(here.raisedCents) }, { label: "Reported, not received", value: dollars(here.reportedCents) }, { label: "Clubs to ask", value: String(left.length) }]} />
          <ProgressBar value={settled} max={here.closing.length} label={`${settled} of ${here.closing.length} clubs settled`} />
          <p className="text-base text-muted-foreground">A club is settled once its money has arrived. Open a club for the message to send and a place to save its answer. After you message one, it comes back {CHECK_BACK} days later if it still needs something.</p>
        </section>
        <ClosingClubs clubs={here.closing} day={day} />
      </DashboardPage>
    );
  }
  if (!s) return <DashboardPage width="lg"><DashboardHeader title="Track clubs" description="Open a project for sign-ups and its clubs will show up here." /></DashboardPage>;
  const all = s.clubs.map((t) => { const p = position(t.state, day); return { t, p, days: Math.max(0, daysBetween(p.since, day)), stuck: needsHelp(t, p, day), done: t.state.fundraisers.filter(counts).length + Number(!!t.state.older) }; });
  const finished = all.reduce((n, x) => n + x.done, 0), goal = targetFor(s.project), left = Math.max(0, daysBetween(day, s.project.end)), need = Math.max(0, goal - finished);
  const dates = daysFor(s.project), rounds = roundsFor(s.project), committed = all.reduce((n, x) => n + x.t.commitment.count, 0), months = askingRound(rounds, day)?.name ?? "";
  const tests: Record<string, (x: (typeof all)[number]) => boolean> = {
    "": () => true, open: (x) => !x.t.commitment.count && !x.done, committed: (x) => x.t.commitment.count > 0, stuck: (x) => x.stuck, us: (x) => x.p.waitingOn === "us", yes: (x) => x.p.stage === "with-advisor" || x.p.stage === "with-school", "no-call": (x) => !x.t.calledOn && !x.t.state.fundraisers.some((f) => f.publishedOn), live: (x) => x.p.stage === "live", finished: (x) => x.done > 0,
  };
  const shown = all.filter(tests[show] ?? tests[""]).sort((a, b) => Number(b.stuck) - Number(a.stuck) || b.days - a.days);
  return (
    <DashboardPage width="lg">
      <DashboardHeader title="Track clubs" description={`${s.project.name}. ${left ? `${left} days left.` : "The project has ended."}`} />
      {tabs}
      <section className="flex flex-col gap-5">
        <Figures large items={[{ label: `Committed, of ${goal}`, value: String(committed) }, { label: "Finished", value: String(finished) }, { label: "Clubs signed up", value: String(all.length) }, { label: "Collected", value: dollars(all.reduce((n, x) => n + x.t.collectedCents, 0)) }]} />
        <ProgressBar value={Math.min(committed, goal)} max={goal} label={`${committed} of ${goal} fundraisers committed`} />
        {rounds.length ? <ul className="flex flex-col gap-1 text-base">{rounds.map((r) => {
          const n = all.reduce((sum, x) => sum + x.t.commitment.dates.filter((d) => inDays(d, [r])).length, 0), more = Math.max(0, r.target - n), wait = daysBetween(day, r.by);
          return <li key={r.name}><strong className="font-medium">{r.name}: {n} of {r.target} committed.</strong>{more && wait >= 0 ? ` ${more} more by ${longDate(r.by)}${wait >= 7 ? `, about ${Math.ceil(more / (wait / 7))} a week` : ""}.` : ""}</li>;
        })}</ul> : null}
        <p className="text-base text-muted-foreground">Committed means a leader, an idea, {dates.length ? `a date from ${daysText(dates)}` : "a date"}, and a page sent to us. High schools also need their advisor&apos;s yes.</p>
        <p className="text-base text-muted-foreground">A fundraiser is finished when its page is closed and at least {COUNTS_AT} people paid.{need && left >= 7 ? ` To reach ${goal}, about ${Math.ceil(need / (left / 7))} have to finish each week.` : ""}{s.reported ? ` ${s.reported} ${s.reported === 1 ? "was" : "were"} run on the older site and reported by the club.` : ""}{s.pending ? <> <Link className={textLink} href="/admin/clubs">{s.pending} new {s.pending === 1 ? "club is" : "clubs are"} waiting to be let in</Link>.</> : null}</p>
      </section>

      <section className="flex flex-col gap-4">
        <nav aria-label="Show" className="flex flex-wrap gap-x-5 gap-y-2 text-base">{Object.entries(SHOW).map(([key, label]) => <Link key={key} aria-current={show === key ? "page" : undefined} className={show === key ? "font-semibold text-foreground" : "text-link"} href={key ? `?show=${key}` : "?"}>{label} {all.filter(tests[key]).length}</Link>)}</nav>
        {shown.length ? <ul className="sr-rows">{shown.map(({ t, p, days, stuck, done }) => {
          const c = t.state, m = directMessage(c, p, { first: t.leaders[0]?.name.split(" ")[0] ?? "", date: t.commitment.date, months: months || "first", welcomed: !!t.contactedOn }), last = t.reminders.map((r) => r.on).sort().pop(), next = dueFor(t, day), f = p.fundraiser;
          return <li key={c.teamId}><details className="group">
            <summary className="sr-row w-full cursor-pointer list-none">
              <span className="sr-row-main"><span className="sr-row-title">{c.name}</span>
                <span className="sr-row-text">{[f && p.stage === "finished" && !done ? `Closed with ${f.payments} paid. It takes ${COUNTS_AT} to count` : STAGE_LABEL[p.stage] + (p.stage !== "finished" && days ? ` for ${days} ${days === 1 ? "day" : "days"}` : ""), f?.title, f && (p.stage === "live" || p.stage === "finished") ? `${dollars(f.collectedCents)} of ${dollars(f.goalCents)}` : ""].filter(Boolean).join(" · ")}{done ? null : <span className="block">{t.commitment.count ? `Committed for ${longDate(t.commitment.date!)}` : `${t.commitment.date ? `Picked ${longDate(t.commitment.date)}. ` : ""}Still needs ${stillNeeds(t.commitment.steps) || "its advisor to say yes"}`}</span>}</span></span>
              <span className="sr-row-side">{stuck ? <strong className="font-semibold text-foreground">{p.waitingOn === "us" ? "Needs you" : "Stuck"}</strong> : done ? `${done} finished` : null}</span>
            </summary>
            <div className="flex flex-col gap-5 pb-8 text-base">
              <p className="max-w-[70ch] text-muted-foreground">{t.leaders.length ? t.leaders.map((l) => `${l.name}, ${l.email}`).join(" · ") : "Nobody leads this club right now"}{c.advisorEmail ? <><br />Advisor: {t.advisorName ? `${t.advisorName}, ` : ""}{c.advisorEmail}{c.advisorDecision === "yes" ? ", said yes" : c.advisorDecision === "no" ? ", said no" : ", hasn't answered"}</> : null}<br />{t.calledOn ? `Had a kickoff call ${shortDate(t.calledOn)}` : "No kickoff call yet"} · {t.inChat ? "In the group chat" : "Hasn't said they joined the group chat"} · {c.remindersOff ? "Reminders are off" : last ? `Last reminder ${shortDate(last)}` : "No reminders yet"}{next.length ? ` · Next one goes out today` : ""}{t.contactedOn ? <><br />You messaged them {shortDate(t.contactedOn)}. Check back {shortDate(addDays(t.contactedOn, CHECK_BACK))}.</> : null}{c.highSchool ? <><br />High school: keep a second adult or their advisor in the chat when you message them.</> : null}</p>
              {p.waitingOn === "us" && f ? <p><Link className={textLink} href={`/admin/clubs/fundraisers/${f.id}`}>Review {f.title}</Link></p> : <CopyText label="Message to send yourself" text={`${m.text} ${BRIDGE_URL}${m.path}`} />}
              <div className="flex flex-wrap items-start gap-3">
                {p.waitingOn === "us" ? null : <ActionForm action={remindNow.bind(null, c.teamId, null)}><SubmitButton size="sm" variant="secondary" pending="Sending…">{p.stage === "with-advisor" ? "Email their advisor" : "Email this for me"}</SubmitButton></ActionForm>}
                {p.waitingOn === "us" ? null : <ActionForm action={markContact.bind(null, c.teamId, t.contactedOn !== day)}><SubmitButton size="sm" variant="outline">{t.contactedOn === day ? "Didn't message them" : "I messaged them"}</SubmitButton></ActionForm>}
                <ActionForm action={markCall.bind(null, t.participationId, !t.calledOn)}><SubmitButton size="sm" variant="outline">{t.calledOn ? "Undo the call" : "Had their kickoff call"}</SubmitButton></ActionForm>
                <Link className={`${textLink} py-2`} href={`/clubs/${c.teamId}`}>Open the club</Link>
              </div>
            </div>
          </details></li>;
        })}</ul> : <p className="text-base text-muted-foreground">No clubs here right now.</p>}
      </section>
    </DashboardPage>
  );
}
