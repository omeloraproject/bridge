"use client";
import { useState } from "react";
import { Choice, ChoiceGroup, Input, Textarea } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { GOAL_CENTS } from "@/lib/clubs/commit";
import { dollars, parseDollars } from "@/lib/clubs/domain";
import { perTicket, ticketsFor } from "@/lib/clubs/event-rules";
import type { FormState } from "@/lib/clubs/form";

export type EventValues = Record<"title" | "description" | "buttonText" | "eventDate" | "startTime" | "endTime" | "location" | "ticketName" | "price" | "cost" | "capacity" | "ticketGoal" | "ticketsPerClub" | "minTickets" | "joinBy" | "advisorBy" | "decideBy" | "depositDue" | "waiverUrl" | "cancellation", string> & { projectIds: string[] };

export function EventForm({ action, values: v, projects, locked }: { action: (state: FormState, form: FormData) => Promise<FormState>; values: EventValues; projects: { id: string; name: string }[]; /** Clubs have joined, so what their schools agreed to can't change. */ locked: boolean }) {
  const [price, setPrice] = useState(v.price), [cost, setCost] = useState(v.cost), [goal, setGoal] = useState(v.ticketGoal);
  const [p, c] = [parseDollars(price), parseDollars(cost)], each = p !== null && c !== null ? perTicket(p, c) : null, need = p !== null && c !== null ? ticketsFor(GOAL_CENTS, p, c) : null;
  const fixed = locked ? { readOnly: true, className: "opacity-60" } : {};
  return (
    <ActionForm action={action} className="gap-9">
      <Input label="Name" name="title" required maxLength={90} defaultValue={v.title} {...fixed} />
      <ChoiceGroup legend="Which projects does it raise money for?" hint="With more than one, each club picks. Its money goes to that project.">
        {projects.map((x) => <Choice key={x.id} multiple name="projectIds" value={x.id} defaultChecked={v.projectIds.includes(x.id)}>{x.name}</Choice>)}
      </ChoiceGroup>
      <div className="grid gap-5 sm:grid-cols-3"><Input label="Day" name="eventDate" type="date" required defaultValue={v.eventDate} {...fixed} /><Input label="Starts" name="startTime" type="time" defaultValue={v.startTime} /><Input label="Ends (optional)" name="endTime" type="time" defaultValue={v.endTime} /></div>
      <Input label="Where" name="location" maxLength={200} defaultValue={v.location} placeholder="Name of the rink, street, borough" />
      <div className="flex flex-col gap-4">
        <div className="grid gap-5 sm:grid-cols-3"><Input label="Ticket" name="ticketName" required maxLength={80} defaultValue={v.ticketName} {...fixed} /><Input label="Ticket price ($)" name="price" required inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} {...fixed} /><Input label="Venue charges, each ($)" name="cost" required inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} /></div>
        {each !== null ? <p role="status" className="text-base text-muted-foreground">{each > 0 && need ? `A ticket raises about ${dollars(each)} after the venue and Hack Club's 7%. A club needs ${need} tickets to raise ${dollars(GOAL_CENTS)}.${Number(goal) ? ` ${goal} tickets raise about ${dollars(Number(goal) * each)}.` : ""}` : "A ticket raises nothing at this price."}</p> : null}
      </div>
      <div className="grid gap-5 sm:grid-cols-3">
        <Input label="Tickets to aim for" name="ticketGoal" required inputMode="numeric" value={goal} onChange={(e) => setGoal(e.target.value)} hint="Each club" {...fixed} />
        <Input label="Most a club can sell" name="ticketsPerClub" required inputMode="numeric" defaultValue={v.ticketsPerClub} hint="Held for each club" {...fixed} />
        <Input label="People the venue fits" name="capacity" inputMode="numeric" defaultValue={v.capacity} hint="Empty means no limit" />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Input label="Deposit due" name="depositDue" type="date" defaultValue={v.depositDue} hint="The day the venue wants it. Optional" />
        <Input label="Last day to join" name="joinBy" type="date" required defaultValue={v.joinBy} hint="On or before the deposit day" />
        <Input label="Advisor details due" name="advisorBy" type="date" required defaultValue={v.advisorBy} hint="Who's coming with each club. We remind them" />
        <Input label="Fewest tickets you need" name="minTickets" inputMode="numeric" defaultValue={v.minTickets} hint="Optional" />
        <Input label="Day you'll decide" name="decideBy" type="date" defaultValue={v.decideBy} hint="Go ahead, or cancel and refund. Needed if you set a fewest" />
      </div>
      <Textarea label="What supporters read" name="description" rows={4} maxLength={3000} defaultValue={v.description} hint="{project} turns into the club's project." {...fixed} />
      <div className="grid gap-5 sm:grid-cols-2"><Input label="Button" name="buttonText" maxLength={18} defaultValue={v.buttonText} {...fixed} /><Input label="Link to the venue's waiver (optional)" name="waiverUrl" type="url" maxLength={500} defaultValue={v.waiverUrl} placeholder="https://" {...fixed} /></div>
      <Textarea label="If it's cancelled, or someone can't come" name="cancellation" rows={2} maxLength={600} defaultValue={v.cancellation} {...fixed} />
      <div><SubmitButton size="lg">Save</SubmitButton></div>
    </ActionForm>
  );
}
