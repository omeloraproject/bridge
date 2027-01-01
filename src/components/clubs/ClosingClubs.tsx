import { Facts } from "@/components/clubs/Facts";
import Link from "next/link";
import { Checkbox, Input, textLink } from "@omelora/sunrise";
import { CopyText } from "@/components/clubs/CopyText";
import { markContact, saveUpdate } from "@/app/(app)/admin/clubs/actions";
import type { Closing } from "@/lib/clubs/close-out";
import { dollars, longDate, shortDate } from "@/lib/clubs/domain";
import { ActionForm, SubmitButton } from "./ActionForm";
import { OpenRow } from "./OpenRow";

/** Clubs in a project that's closing out: what each one owes, what to send it, and a place for its answer. */
export function ClosingClubs({ clubs, day, open }: { clubs: Closing[]; day: string; /** The club a link leads to. */ open?: string }) {
  return <ul className="sr-rows">{clubs.map((c) => <li key={c.participationId} id={`club-${c.teamId}`} className="scroll-mt-20"><OpenRow open={open === c.teamId || undefined} className="gap-6" title={c.name} text={<><Facts items={[c.line, c.idea]} />{c.next ? <span className="block text-foreground">{longDate(c.on)}: {c.next}</span> : null}</>} side={c.settled ? "Settled" : c.contactedOn && c.on > day ? `Messaged ${shortDate(c.contactedOn)}` : c.on > day ? null : c.late ? <strong className="font-semibold text-[#8f1d1d]">Late</strong> : <strong className="font-semibold text-foreground">Ask today</strong>}>
      <p className="break-words text-muted-foreground">{c.contact ? `Contact: ${c.contact}` : <>We don&apos;t have a contact for this club yet. <Link className={textLink} href={`/clubs/${c.teamId}/people`}>Add a leader</Link></>}</p>
      <CopyText label="Message to send" text={c.message} />
      <div className="flex flex-wrap items-center gap-3">
        <ActionForm action={markContact.bind(null, c.teamId, c.contactedOn !== day)}><SubmitButton size="sm" variant="outline" pending={c.contactedOn === day ? "Mark as contacted" : "Mark as not contacted"}>{c.contactedOn === day ? "Mark as not contacted" : "Mark as contacted"}</SubmitButton></ActionForm>
        <Link className={textLink} href={`/clubs/${c.teamId}`}>Open the club</Link>
        {c.contactedOn ? <span className="text-muted-foreground">You messaged them {shortDate(c.contactedOn)}.</span> : null}
      </div>
      <ActionForm action={saveUpdate.bind(null, c.participationId)}>
        <p className="font-medium">Their response</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input id={`date-${c.participationId}`} label="Fundraiser day" name="date" type="date" defaultValue={c.date} />
          <Input id={`raised-${c.participationId}`} label="Amount raised" name="raised" inputMode="decimal" placeholder="250" defaultValue={c.reportedCents ? dollars(c.reportedCents).replace(/[$,]/g, "") : ""} />
        </div>
        <div className="flex flex-wrap gap-x-8 gap-y-3"><Checkbox name="sent" defaultChecked={c.sent}>Proceeds sent</Checkbox><Checkbox name="arrived" defaultChecked={c.arrived}>Proceeds received</Checkbox></div>
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <Input id={`next-${c.participationId}`} label="Next step" name="next" maxLength={300} defaultValue={c.next} />
          <Input id={`on-${c.participationId}`} label="On" name="on" type="date" defaultValue={c.on} />
        </div>
        <input type="hidden" name="wasNext" value={c.next} /><input type="hidden" name="wasOn" value={c.on} />
        <div><SubmitButton size="sm">Save</SubmitButton></div>
      </ActionForm>
  </OpenRow></li>)}</ul>;
}
