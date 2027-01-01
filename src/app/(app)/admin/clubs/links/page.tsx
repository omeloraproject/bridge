import { BRAND } from "@omelora/sunrise/brand";
import { Facts } from "@/components/clubs/Facts";
import { Suspense } from "react";
import { DashboardPage, Figures, SectionTitle } from "@omelora/sunrise";
import { OpenRow } from "@/components/clubs/OpenRow";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { CopyText } from "@/components/clubs/CopyText";
import { TabTitle } from "@/components/clubs/TabTitle";
import { staffPage } from "@/lib/clubs/access";
import { askingRound, roundsFor, type Round } from "@/lib/clubs/commit";
import { longDate, shortDate } from "@/lib/clubs/domain";
import { addDays } from "@/lib/clubs/follow-up";
import { nextFor } from "@/lib/clubs/events";
import { clubMessage, clubsIn, daysOpen, followUpOn, inviteLinks, support as supportFor, toFollowUp, toSend, when } from "@/lib/clubs/invites";
import { links, openProjects, read, str } from "@/lib/clubs/records";
import { InviteClub } from "@/components/clubs/InviteClub";
import { pretendToday } from "@/lib/clubs/reminders";
import { markSent } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Invite clubs" };

/** Each stint's first message to a lieutenant governor, before their links. It asks for dates within two weeks, then stops showing. */
const deadline = (r: Round) => addDays(r.asking, 11), dayName = (d: string) => longDate(d).split(", ")[1];
const firstAsk = (name: string, r: Round) => `Hi${name ? ` ${name.split(" ")[0]}` : ""}! We're getting ${r.target} clubs to each run one fundraiser this ${r.name} to build a computer lab in Nigeria. Can you get 3 clubs in your division to pick a date by ${dayName(deadline(r))}? It's all online, and we give them the page, posters and words to send. I'll send you one message with their links. Which 3 should we start with?`;
/** The same ask while a Fundraiser is open. */
type Open = NonNullable<Awaited<ReturnType<typeof nextFor>>>;
const eventAsk = (name: string, e: Open, support: string) => `Hi${name ? ` ${name.split(" ")[0]}` : ""}! Our ${e.title} is on ${when(e)}, and we'd love for your division to be part of it. Can you get 3 clubs to join by ${dayName(e.joinBy)}? We book the venue, and we give each club its own ticket page, posters and words to send. Each club aims to sell ${e.ticketGoal} tickets, and everything left after venue costs and fees goes to ${support}. I'll send you one message with their links. Which 3 should we start with?`;

/** Personal links, grouped by the liaison who can pass them on, with one message for each group. */
export default async function InvitePage({ searchParams }: { searchParams: Promise<{ today?: string }> }) {
  const [, open, { today }] = await Promise.all([staffPage(), openProjects(), searchParams]), project = open[0], day = pretendToday(today ?? null);
  if (!project) return <DashboardPage width="lg"><TabTitle>Invite clubs</TabTitle><p className="text-base text-muted-foreground">Open a project for registration to view its links.</p></DashboardPage>;
  const [all, terms, people, event] = await Promise.all([inviteLinks(project), read("Liaisons History"), read("Liaisons"), nextFor(project.id)]), joined = event ? await clubsIn(event.id) : all.filter((x) => x.joined).length;
  const support = event ? supportFor(event, open) : "";
  const groups = [...new Set(all.map((x) => x.term))].map((term) => {
    const list = all.filter((x) => x.term === term);
    const t = terms.find((x) => x.id === term), who = people.find((p) => p.id === links(t?.fields.Liaison)[0]), division = str(t?.fields.Division);
    return { term, name: str(who?.fields.Name), email: str(who?.fields.Email), division: /^\d+$/.test(division) ? `Division ${division}` : division, list: list.sort((a, b) => a.name.localeCompare(b.name)), district: str(t?.fields.District), waiting: toSend(list), due: toFollowUp(list, day), next: list.map(followUpOn).filter(Boolean).sort()[0] ?? "" };
  }).sort((a, b) => Number(!a.term) - Number(!b.term) || b.due.length - a.due.length || b.waiting.length - a.waiting.length || a.division.localeCompare(b.division, undefined, { numeric: true }));
  const ask = askingRound(roundsFor(project), day), asking = !!event || (!!ask && day <= deadline(ask));
  const count = (n: number) => `${n} ${n === 1 ? "club" : "clubs"}`;
  return (
    <DashboardPage width="lg">
      <TabTitle>Invite clubs</TabTitle>
      <Figures large items={[{ label: "Not sent yet", value: String(toSend(all).length) }, { label: "Sent, not joined", value: String(all.filter((x) => x.sentOn && !x.joined).length) }, { label: "To follow up", value: String(toFollowUp(all, day).length) }, { label: event ? `In ${event.title}` : "Joined", value: String(joined) }]} />

      {groups.length ? <section className="flex flex-col gap-4"><SectionTitle>Links to send</SectionTitle><ul className="sr-rows">{groups.map((g) => {
        const joined = g.list.filter((x) => x.joined).length, first = g.name.split(" ")[0], n = g.waiting.length, late = g.due.length;
        return <li key={g.term || "none"}><OpenRow title={g.term ? [g.division, g.name].filter(Boolean).join(", ") || "A liaison" : "Clubs with no liaison"} text={<Facts items={[g.district, g.email, `${joined} of ${count(g.list.length)} joined`]} />} side={late ? <strong className="font-semibold text-foreground">{late} to follow up</strong> : n ? <strong className="font-semibold text-foreground">{n} to send</strong> : g.next ? `Follow up ${shortDate(g.next)}` : joined === g.list.length ? "All joined" : "All sent"}>
          {late && g.term ? <><CopyText label={`Remind ${first || "them"} about ${count(late)}`} text={`Hi${first ? ` ${first}` : ""}! Thank you for sharing our invitations. ${late === 1 ? "This club hasn't" : "These clubs haven't"} registered yet, so could you check in with ${late === 1 ? "it" : "them"}? ${event ? `Registration for our ${event.title} closes ${longDate(event.joinBy)}.` : "Registering takes a few minutes."} If anyone has questions, I'm happy to answer them.\n\n${g.due.map((x) => `${x.name}: ${x.url}`).join("\n")}`} />
            <ActionForm className="items-start" action={async () => { "use server"; return markSent(g.due.map((x) => x.id), true); }}><SubmitButton size="sm" variant="outline">Mark the reminder as sent</SubmitButton></ActionForm></> : null}
          {asking && g.term && n ? <CopyText label={`First, ask ${first || "them"} for 3 clubs`} text={event ? eventAsk(g.name, event, support) : firstAsk(g.name, ask!)} /> : null}
          {n && g.term ? <><CopyText label={`${asking ? "Then send" : "Send"} ${first || "them"} ${n} ${n === 1 ? "link" : "links"}`} text={`Hi${first ? ` ${first}` : ""}! ${asking ? "Thank you for helping! " : `We're ${BRAND.name}, a youth-led nonprofit project. `}${event ? "" : `We're raising money for our project, \u201c${project.name}\u201d. `}Could you share these with your clubs? Each club has its own link, so please send each one only to that club. ${event ? `We're inviting them to our ${event.title} on ${when(event)}. Proceeds go to ${support}. We book the venue and create each club's ticket page, and clubs sell tickets to members, friends and family. Registration closes ${longDate(event.joinBy)}, and there's no cost to the club.` : `They'll choose a date from ${daysOpen(project)} when they register. A first fundraiser takes about a week, and there's no cost to the club.`}\n\n${g.waiting.map((x) => `${x.name}: ${x.url}`).join("\n")}`} />
            <ActionForm className="items-start" confirm={`Mark ${n} as sent?`} action={async () => { "use server"; return markSent(g.waiting.map((x) => x.id), true); }}><SubmitButton size="sm" variant="outline">Mark {n === 1 ? "it" : `all ${n}`} as sent</SubmitButton></ActionForm></> : null}
          <details open={!g.term || !n}><summary className="w-fit cursor-pointer font-medium text-link">Each club</summary><ul className="mt-4 flex flex-col gap-5">{g.list.map((x) => <li key={x.id} className="flex flex-col gap-2">
            {x.joined ? <p><strong className="font-medium">{x.name}</strong> joined.</p> : <><CopyText label={x.name} text={x.sentOn && followUpOn(x) <= day ? `Hi ${x.name}! We wanted to check whether you saw our invitation. ${event ? `Registration for our ${event.title} closes ${longDate(event.joinBy)}, and we'd love to have your club with us.` : "We'd love to host a fundraiser with your club."} You can register with your club's own link, and I'm happy to answer any questions: ${x.url}` : clubMessage({ ...x, project, event, projects: open })} />
              <p className="break-words text-muted-foreground">{x.contact ? `Send it to ${x.contact}.` : "We don't have a contact for this club yet."}</p>
              <ActionForm className="flex-row flex-wrap items-center gap-3" action={async () => { "use server"; return markSent([x.id], !x.sentOn); }}><SubmitButton size="sm" variant="ghost" pending={x.sentOn ? "Mark as sent" : "Mark as not sent"}>{x.sentOn ? "Mark as not sent" : "Mark as sent"}</SubmitButton>{x.sentOn ? <p className="text-muted-foreground">Sent {shortDate(x.sentOn)}. Follow up {shortDate(followUpOn(x))}.</p> : null}</ActionForm></>}
          </li>)}</ul></details>
        </OpenRow></li>;
      })}</ul></section> : null}

      <section className="flex flex-col gap-4"><SectionTitle>A club that isn&apos;t listed</SectionTitle>
        <ul className="sr-rows"><li><OpenRow title="Create an invitation link" text={event ? `Invites a club you've already spoken with to ${event.title}. Its first leader is approved automatically.` : "For a club you've already spoken with. Its first leader is approved automatically."}>
          <Suspense fallback={<div className="h-24 animate-pulse rounded-2xl bg-muted" role="status" aria-label="Loading clubs" />}><InviteClub id="invite-club" event={event} projects={open} /></Suspense>
        </OpenRow></li></ul></section>
    </DashboardPage>
  );
}
