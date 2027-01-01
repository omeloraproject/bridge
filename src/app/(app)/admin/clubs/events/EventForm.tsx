"use client";
import { useState } from "react";
import { Choice, ChoiceGroup, Input, Textarea } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { dollars, isDate, parseDollars } from "@/lib/clubs/domain";
import { goalLine, perTicket, startingDates } from "@/lib/clubs/event-rules";
import { BRAND } from "@omelora/sunrise/brand";
import type { FormState } from "@/lib/clubs/form";

export type EventValues = Record<"title" | "description" | "buttonText" | "eventDate" | "startTime" | "endTime" | "location" | "ticketName" | "price" | "cost" | "capacity" | "ticketGoal" | "ticketsPerClub" | "ticketTarget" | "minTickets" | "joinBy" | "advisorBy" | "decideBy" | "depositDue" | "waiverUrl" | "waiverGroup" | "cancellation", string> & { projectIds: string[] };

export function EventForm({ action, values: v, projects, locked }: { action: (state: FormState, form: FormData) => Promise<FormState>; values: EventValues; projects: { id: string; name: string }[]; /** Clubs have joined, so what their schools agreed to can't change. */ locked: boolean }) {
  const [price, setPrice] = useState(v.price), [cost, setCost] = useState(v.cost), [goal, setGoal] = useState(v.ticketGoal), [target, setTarget] = useState(v.ticketTarget);
  const [dates, setDates] = useState({ joinBy: v.joinBy, advisorBy: v.advisorBy, depositDue: v.depositDue, decideBy: v.decideBy }), [least, setLeast] = useState(v.minTickets), [day, setDay] = useState(v.eventDate);
  const set = (name: keyof typeof dates) => (e: { target: { value: string } }) => setDates((d) => ({ ...d, [name]: e.target.value }));
  /** The deadlines follow the day of the event, until clubs have joined. */
  const move = (to: string) => { setDay(to); if (isDate(to)) setDates(startingDates(to)); };
  const [p, c] = [parseDollars(price), parseDollars(cost)], each = p !== null && c !== null ? perTicket(p, c) : null, [aim, all] = [Number(goal) || 0, Number(target) || 0];
  const fixed = locked ? { readOnly: true, className: "opacity-60" } : {};
  return (
    <ActionForm action={action} className="gap-9">
      <Input label="Name" name="title" required maxLength={90} defaultValue={v.title} {...fixed} />
      <ChoiceGroup legend="Which projects will this fundraiser support?" hint="If you select more than one, each club chooses the project its proceeds will support.">
        {projects.map((x) => <Choice key={x.id} multiple name="projectIds" value={x.id} defaultChecked={v.projectIds.includes(x.id)}>{x.name}</Choice>)}
      </ChoiceGroup>
      <div className="grid gap-5 sm:grid-cols-3"><Input label="Day" name="eventDate" type="date" required value={day} onChange={(e) => move(e.target.value)} {...fixed} /><Input label="Starts" name="startTime" type="time" defaultValue={v.startTime} /><Input label="Ends (optional)" name="endTime" type="time" defaultValue={v.endTime} /></div>
      <Input label="Where" name="location" maxLength={200} defaultValue={v.location} placeholder="Venue name, street address, borough" />
      <div className="flex flex-col gap-4">
        <div className="grid gap-5 sm:grid-cols-3"><Input label="Ticket" name="ticketName" required maxLength={80} defaultValue={v.ticketName} {...fixed} /><Input label="Ticket price ($)" name="price" required inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} {...fixed} /><Input label="Venue cost per person ($)" name="cost" required inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} /></div>
        {each !== null ? <p role="status" className="text-base text-muted-foreground">{each > 0 ? `Each ticket raises about ${dollars(each)} after the venue cost and our fiscal sponsor's 7% fee.${aim ? ` A club that sells ${aim} raises about ${dollars(aim * each)}.` : ""}${all ? ` ${goalLine({ ticketTarget: all, ticketGoal: aim, priceCents: p!, costCents: c! })}` : ""}` : "Tickets won't raise any funds at this price."}</p> : null}
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Input label="Registration deadline" name="joinBy" type="date" required value={dates.joinBy} onChange={set("joinBy")} hint="On or before the day advisor details are due" />
        <Input label="Total ticket goal" name="ticketTarget" inputMode="numeric" value={target} onChange={(e) => setTarget(e.target.value)} hint="Across every club (optional)" />
        <Input label="Minimum tickets needed" name="minTickets" inputMode="numeric" value={least} onChange={(e) => { setLeast(e.target.value); if (!dates.decideBy && isDate(day)) set("decideBy")({ target: { value: startingDates(day).decideBy } }); }} hint="Optional, for a venue that needs a certain number" />
        {least ? <Input label="Decision date" name="decideBy" type="date" required value={dates.decideBy} onChange={set("decideBy")} hint="When you'll confirm or cancel the event" /> : null}
      </div>
      {/* A required box in here can't be pointed out while it's closed, so it opens itself. */}
      <details className="border-t border-border pt-5" onInvalidCapture={(e) => { e.currentTarget.open = true; }}><summary className="w-fit cursor-pointer text-base font-medium text-link">Ticket limits, deadlines, waiver and page wording</summary><div className="mt-6 flex flex-col gap-9">
      <div className="grid gap-5 sm:grid-cols-3">
        <Input label="Ticket goal" name="ticketGoal" required inputMode="numeric" value={goal} onChange={(e) => setGoal(e.target.value)} hint="Each club" {...fixed} />
        <Input label="Ticket limit per club" name="ticketsPerClub" required inputMode="numeric" defaultValue={v.ticketsPerClub} hint="Reserved for each club" {...fixed} />
        <Input label="Venue capacity" name="capacity" inputMode="numeric" defaultValue={v.capacity} hint="Leave blank for no limit" />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Input label="Deposit due" name="depositDue" type="date" value={dates.depositDue} onChange={set("depositDue")} hint="The date set by the venue (optional)" />
        <Input label="Advisor details due" name="advisorBy" type="date" required value={dates.advisorBy} onChange={set("advisorBy")} hint="When clubs must submit their advisor's details. We'll send reminders" />
      </div>
      <Textarea label="Event description" name="description" rows={4} maxLength={3000} defaultValue={v.description} hint="Write {project} where the name of each club's project should appear." {...fixed} />
      <div className="grid gap-5 sm:grid-cols-2"><Input label="Button" name="buttonText" maxLength={18} defaultValue={v.buttonText} {...fixed} /></div>
      <div className="grid gap-5 sm:grid-cols-2"><Input label="Link to the venue's waiver (optional)" name="waiverUrl" type="url" maxLength={500} defaultValue={v.waiverUrl} placeholder="https://" {...fixed} /><Input label="Group name for the waiver" name="waiverGroup" maxLength={100} defaultValue={v.waiverGroup} placeholder={BRAND.name} hint="The name on your venue booking" /></div>
      <Textarea label="Cancellation and refund policy" name="cancellation" rows={2} maxLength={600} defaultValue={v.cancellation} {...fixed} />
      </div></details>
      <div><SubmitButton size="lg">Save</SubmitButton></div>
    </ActionForm>
  );
}
