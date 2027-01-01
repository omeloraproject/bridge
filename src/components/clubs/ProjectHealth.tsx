import { Facts } from "@/components/clubs/Facts";
import Link from "next/link";
import { CircleAlert, CircleCheck, CircleDashed, TriangleAlert } from "lucide-react";
import { textLink } from "@omelora/sunrise";
import { dollars, longDate } from "@/lib/clubs/domain";
import { LIGHT_LABEL, type Light } from "@/lib/clubs/health";
import type { ProjectCard } from "@/lib/clubs/project-health";
import { OpenRow } from "./OpenRow";
import { MoneyChart } from "./MoneyChart";

const whole = (cents: number) => dollars(Math.round(cents / 100) * 100);
/** Always a color, an icon and a word together, so the color is never the only sign. */
const LOOK: Record<Light, { bar: string; track: string; pill: string; Icon: typeof CircleCheck }> = {
  good: { bar: "bg-[#0b7a4b]", track: "bg-[#dcefe5]", pill: "bg-[#e3f6ec] text-[#0b5d3b]", Icon: CircleCheck },
  watch: { bar: "bg-[#f28c18]", track: "bg-[#fdebd5]", pill: "bg-[#fdebd5] text-[#7a3d00]", Icon: TriangleAlert },
  behind: { bar: "bg-[#c62828]", track: "bg-[#fbe0e0]", pill: "bg-[#fde8e8] text-[#8f1d1d]", Icon: CircleAlert },
  done: { bar: "bg-[#0b7a4b]", track: "bg-[#dcefe5]", pill: "bg-[#e3f6ec] text-[#0b5d3b]", Icon: CircleCheck },
  short: { bar: "bg-[#f28c18]", track: "bg-[#fdebd5]", pill: "bg-[#fdebd5] text-[#7a3d00]", Icon: TriangleAlert },
  early: { bar: "bg-[#8a8a8a]", track: "bg-muted", pill: "bg-muted text-foreground", Icon: CircleDashed },
  closing: { bar: "bg-[#f28c18]", track: "bg-[#fdebd5]", pill: "bg-[#fdebd5] text-[#7a3d00]", Icon: TriangleAlert },
  none: { bar: "bg-[#8a8a8a]", track: "bg-muted", pill: "bg-muted text-foreground", Icon: CircleDashed },
};
function Pill({ light }: { light: Light }) {
  const { pill, Icon } = LOOK[light];
  return <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ${pill}`}><Icon aria-hidden="true" className="h-4 w-4" />{LIGHT_LABEL[light]}</span>;
}

/** Days with money before a chart says more than the total does. */
const CHART_FROM = 3;
/** How many clubs Home shows before it links to the rest. */
const SHOWN = 6;
function Clubs({ card: c, links }: { card: ProjectCard; links?: boolean }) {
  if (!c.clubs.length) return c.project.open ? <p className="text-base text-muted-foreground">No clubs yet.</p> : null;
  return (
    <div className="border-t border-border pt-4">
      <p className="text-base font-medium">{c.clubs.length} {c.clubs.length === 1 ? "club" : "clubs"}</p>
      <ul className="mt-2 flex flex-col">{c.clubs.slice(0, SHOWN).map((x) => <li key={x.teamId} className="flex items-start justify-between gap-3 py-2 text-base">
        <span className="min-w-0"><span className="block break-words font-medium">{x.name}</span><span className={`flex items-center gap-1.5 text-sm ${x.late ? "font-medium text-[#8f1d1d]" : x.done ? "text-[#0b5d3b]" : "text-muted-foreground"}`}>{x.late ? <CircleAlert aria-label="Late:" className="h-3.5 w-3.5 shrink-0" /> : x.done ? <CircleCheck aria-hidden="true" className="h-3.5 w-3.5 shrink-0" /> : null}{x.line}</span></span>
        {x.cents ? <span className="tabular-nums">{whole(x.cents)}</span> : null}</li>)}</ul>
      {links ? <p className="mt-2 text-base"><Link className={textLink} href={`/admin/clubs/track?project=${c.project.id}`}>{c.clubs.length > SHOWN ? `See all ${c.clubs.length}` : "View clubs"}</Link></p> : c.clubs.length > SHOWN ? <p className="mt-2 text-base text-muted-foreground">And {c.clubs.length - SHOWN} more</p> : null}
    </div>
  );
}

/** The short version, for Home, where three sit side by side. */
export function ProjectSummary({ card: c, links }: { card: ProjectCard; links?: boolean }) {
  const look = LOOK[c.light], goal = c.project.goal * 100, part = goal ? Math.min(100, Math.max(0, (c.netCents / goal) * 100)) : 0;
  return (
    <article aria-label={c.project.name} className="overflow-hidden rounded-2xl border border-border bg-background">
      <div aria-hidden="true" className={`h-1.5 ${look.bar}`} />
      <div className="flex flex-col gap-4 p-5">
        <header className="flex flex-col items-start gap-3"><h2 className="text-lg font-semibold leading-snug tracking-tight">{c.project.name}</h2><Pill light={c.light} /><p className="text-base text-muted-foreground">{c.reason}</p></header>
        <div><p><span className="text-3xl font-semibold tracking-tight tabular-nums">{whole(c.raisedCents)}</span> <span className="text-base text-muted-foreground">raised{goal ? ` of ${dollars(goal)}` : ""}</span></p>
          {goal ? <div role="progressbar" aria-label={`${dollars(Math.max(0, c.netCents))} of ${dollars(goal)}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(part)} className={`mt-3 h-2 overflow-hidden rounded-full ${look.track}`}><div className={`h-full rounded-full ${look.bar}`} style={{ width: `${part}%` }} /></div> : null}
          {c.reportedCents ? <p className="mt-1 text-base text-muted-foreground">{dollars(c.reportedCents)} reported but not yet received</p> : null}
          <p className="mt-2 text-base text-muted-foreground"><Facts items={c.closing.length ? [] : [c.rounds.length ? `${c.committed} of ${c.target} committed` : "", `${c.finished} finished`, `${c.inProgress} in progress`]} /></p></div>
        {c.money.length >= CHART_FROM ? <MoneyChart money={c.money} from={c.project.start || c.money[0].date} to={c.day} /> : null}
        <Clubs card={c} links={links} />
      </div>
    </article>
  );
}

/** One project at a glance: how it's going, the money by date, and the fundraisers behind it. */
export function ProjectHealth({ card: c, links }: { card: ProjectCard; /** Only for people who can open the clubs pages. */ links?: boolean }) {
  const look = LOOK[c.light], over = c.project.status === "Completed", unknown = over && !c.raisedCents && !c.finished && !c.reportedCents, goal = c.project.goal * 100, notes = [
    c.reportedCents ? `Another ${dollars(c.reportedCents)} has been reported, and we haven't confirmed that it arrived.${c.reportedUncostedCents ? ` ${dollars(c.reportedUncostedCents)} of it has no costs on Airtable yet.` : ""}` : "",
    c.uncosted.count ? `${dollars(c.uncosted.cents)} isn't in the total after costs, because ${c.uncosted.count === 1 ? "one fundraiser doesn't" : `${c.uncosted.count} fundraisers don't`} have Money Spent filled in on Airtable.` : "",
    c.small ? `${c.small} closed without enough tickets or payments to count, so ${c.small === 1 ? "it isn't" : "they aren't"} counted.` : "",
    c.quiet ? `${c.quiet} ${c.quiet === 1 ? "club" : "clubs"} registered but never submitted a result.` : "",
  ].filter(Boolean);
  return (
    <OpenRow className="gap-6" title={c.project.name} text={c.reason} side={<span className="flex items-center gap-4">{unknown ? null : <span className="hidden tabular-nums sm:inline">{whole(c.raisedCents)} raised</span>}<Pill light={c.light} /></span>}>
        {unknown ? <p className="text-base text-muted-foreground">This project&apos;s finances and fundraisers aren&apos;t recorded in Bridge.</p> : <dl className="grid grid-cols-3 gap-4">{[["Raised", whole(c.raisedCents)], [c.rounds.length ? `Finished, of ${c.target}` : "Finished", c.finished], ...(over ? [] : [["In progress", c.inProgress]])].map(([label, value]) => <div key={label} className="flex min-w-0 flex-col-reverse justify-end"><dt className="mt-1 text-base text-muted-foreground">{label}</dt><dd className="text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">{value}</dd></div>)}</dl>}

        {goal && !unknown ? <div className="flex flex-col gap-2">
          <div role="progressbar" aria-label={`${dollars(Math.max(0, c.netCents))} of ${dollars(goal)}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(100, Math.max(0, (c.netCents / goal) * 100)))} className={`h-2 overflow-hidden rounded-full ${look.track}`}><div className={`h-full rounded-full ${look.bar}`} style={{ width: `${Math.min(100, Math.max(0, (c.netCents / goal) * 100))}%` }} /></div>
          <p className="text-base text-muted-foreground">{c.netCents <= 0 && c.uncosted.cents + c.reportedUncostedCents ? `Costs are needed to show progress toward the ${dollars(goal)} goal` : `${whole(Math.max(0, c.netCents))} after fees and costs, of the ${dollars(goal)} goal`}</p>
        </div> : null}

        {c.rounds.length ? <ul className="flex flex-col gap-3 text-base">{c.rounds.map((r) => <li key={r.name} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border pt-3"><span><strong className="font-medium">{r.name}</strong> <span className="text-muted-foreground"><Facts items={[`${r.committed} of ${r.target} committed`, `${r.finished} finished`, c.day <= r.by && `Dates due ${longDate(r.by)}`]} /></span></span>{r.light === "early" ? null : <Pill light={r.light} />}</li>)}</ul> : null}

        {c.money.length >= CHART_FROM ? <MoneyChart money={c.money} from={c.project.start || c.money[0].date} to={c.project.end && c.project.end < c.day ? c.project.end : c.day} /> : over || c.money.length ? null : <p className="text-base text-muted-foreground">No online payments yet. They&apos;ll appear here by date.</p>}
        {notes.length ? <p className="text-base text-muted-foreground">{notes.join(" ")}</p> : null}
        <Clubs card={c} links={links} />
    </OpenRow>
  );
}
