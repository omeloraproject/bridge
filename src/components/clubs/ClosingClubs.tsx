import Link from "next/link";
import { Checkbox, Input, textLink } from "@omelora/sunrise";
import { CopyText } from "@/app/clubs/[team]/fundraisers/[id]/share/ShareTools";
import { markContact, saveUpdate } from "@/app/admin/clubs/actions";
import type { Closing } from "@/lib/clubs/close-out";
import { dollars, longDate, shortDate } from "@/lib/clubs/domain";
import { ActionForm, SubmitButton } from "./ActionForm";

/** Clubs in a project that's closing out: what each one owes, what to send it, and a place for its answer. */
export function ClosingClubs({ clubs, day }: { clubs: Closing[]; day: string }) {
  return <ul className="sr-rows">{clubs.map((c) => <li key={c.participationId}><details className="group">
    <summary className="sr-row w-full cursor-pointer list-none">
      <span className="sr-row-main"><span className="sr-row-title">{c.name}</span><span className="sr-row-text">{[c.line, c.idea].filter(Boolean).join(" · ")}{c.next ? <span className="block text-foreground">{longDate(c.on)}: {c.next}</span> : null}</span></span>
      <span className="sr-row-side">{c.settled ? "Settled" : c.late ? <strong className="font-semibold text-[#8f1d1d]">Late</strong> : c.on <= day ? <strong className="font-semibold text-foreground">Ask today</strong> : null}</span>
    </summary>
    <div className="flex flex-col gap-6 pb-8 text-base">
      <CopyText label="Message to send yourself" text={c.message} />
      <div className="flex flex-wrap items-center gap-3">
        <ActionForm action={markContact.bind(null, c.teamId, c.contactedOn !== day)}><SubmitButton size="sm" variant="secondary">{c.contactedOn === day ? "Didn't message them" : "I messaged them"}</SubmitButton></ActionForm>
        <Link className={textLink} href={`/clubs/${c.teamId}`}>Open the club</Link>
        {c.contactedOn ? <span className="text-muted-foreground">You messaged them {shortDate(c.contactedOn)}.</span> : null}
      </div>
      <ActionForm action={saveUpdate.bind(null, c.participationId)}>
        <p className="font-medium">What they told you</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input id={`date-${c.participationId}`} label="Fundraiser day" name="date" type="date" defaultValue={c.date} />
          <Input id={`raised-${c.participationId}`} label="How much they raised" name="raised" inputMode="decimal" placeholder="250" defaultValue={c.reportedCents ? dollars(c.reportedCents).replace(/[$,]/g, "") : ""} />
        </div>
        <div className="flex flex-wrap gap-x-8 gap-y-3"><Checkbox name="sent" defaultChecked={c.sent}>They sent the money</Checkbox><Checkbox name="arrived" defaultChecked={c.arrived}>The money arrived</Checkbox></div>
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <Input id={`next-${c.participationId}`} label="Next step" name="next" maxLength={300} defaultValue={c.next} />
          <Input id={`on-${c.participationId}`} label="On" name="on" type="date" defaultValue={c.on} />
        </div>
        <input type="hidden" name="wasNext" value={c.next} /><input type="hidden" name="wasOn" value={c.on} />
        <div><SubmitButton size="sm">Save</SubmitButton></div>
      </ActionForm>
    </div>
  </details></li>)}</ul>;
}
