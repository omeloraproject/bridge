import Link from "next/link";
import { SectionTitle, textLink } from "@omelora/sunrise";
import { contactLine, contactsByClub } from "@/lib/clubs/access";
import { CopyText } from "@/components/clubs/CopyText";
import { markContact } from "@/app/(app)/admin/clubs/actions";
import { askingRound, roundsFor } from "@/lib/clubs/commit";
import { dollars, longDate, shortDate } from "@/lib/clubs/domain";
import { daysBetween, directMessage, position, STAGE_LABEL } from "@/lib/clubs/follow-up";
import { outstanding } from "@/lib/clubs/numbers";
import { projectCards } from "@/lib/clubs/project-health";
import { needsHelp, seasonOf } from "@/lib/clubs/reminders";
import { BRIDGE_URL } from "@/lib/urls";
import { ActionForm, SubmitButton } from "./ActionForm";
import { ClosingClubs } from "./ClosingClubs";

/** For staff only: where a club stands, when it last heard from us, what it owes, and what to send it. */
export async function StaffSummary({ teamId, projectId, day, next }: { /** What the club's own page asks its leaders to do. */ next: { title: string; href: string } | null; teamId: string; /** The project it's working on now. */ projectId?: string; day: string }) {
  const [cards, season, contacts, reported] = await Promise.all([projectCards(day), projectId ? seasonOf(projectId) : null, contactsByClub(), outstanding()]);
  const closing = cards.flatMap((c) => c.closing).filter((c) => c.teamId === teamId), t = season?.clubs.find((c) => c.state.teamId === teamId && (c.state.fundraisers.length || !closing.length));
  const p = t ? position(t.state, day) : null, contacted = t?.contactedOn, reminded = t?.reminders.map((r) => r.on).sort().pop();
  const owed = reported.filter((o) => o.teamId === teamId).reduce((n, o) => n + o.reported - o.received, 0), waiting = p ? Math.max(0, daysBetween(p.since, day)) : 0;
  const message = t && p && p.waitingOn !== "us" ? directMessage(t.state, p, { first: t.leaders[0]?.name.split(" ")[0] ?? "", date: t.commitment.date, months: askingRound(roundsFor(season!.project), day)?.name || "first", welcomed: !!t.contactedOn }) : null;
  // A club that only has an earlier fundraiser to settle has all of this in its row below.
  const facts = [
    !p ? ["", ""] : ["Status", `${STAGE_LABEL[p.stage]}${p.stage !== "finished" && waiting ? ` for ${waiting} ${waiting === 1 ? "day" : "days"}` : ""}${needsHelp(t!, p, day) ? ". Needs follow-up" : ""}`],
    !p ? ["", ""] : ["Last contact", contacted ? `You messaged them ${shortDate(contacted)}` : reminded ? `Reminder sent ${shortDate(reminded)}` : "None recorded"],
    t?.commitment.date ? ["Date", longDate(t.commitment.date)] : ["", ""],
    owed && (p || !closing.length) ? ["Proceeds not yet received", dollars(owed)] : ["", ""],
    p || !closing.length ? ["Contact", contactLine(contacts.get(teamId)) || "None on file"] : ["", ""],
  ].filter(([label]) => label);
  return (
    <section aria-label="For staff" className="flex flex-col gap-5">
      <SectionTitle>Where this club stands</SectionTitle>
      {facts.length ? <dl className="grid gap-x-8 gap-y-3 text-base sm:grid-cols-2 lg:grid-cols-4">{facts.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-muted-foreground">{label}</dt><dd className="break-words">{value}</dd></div>)}</dl> : null}
      {next ? <p className="text-base">What its leaders see next: <Link className={textLink} href={next.href}>{next.title}</Link></p> : null}
      {message ? <><CopyText label="Message to send" text={`${message.text} ${BRIDGE_URL}${message.path}`} />
        <ActionForm action={markContact.bind(null, teamId, t!.contactedOn !== day)}><div><SubmitButton size="sm" variant="outline">{t!.contactedOn === day ? "Mark as not contacted" : "Mark as contacted"}</SubmitButton></div></ActionForm></> : null}
      {closing.length ? <ClosingClubs clubs={closing} day={day} /> : null}
    </section>
  );
}
