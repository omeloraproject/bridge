import { dollars, longDate, type Kind } from "./domain.ts";

/**
 * Where each club is, who it's waiting on, and which reminder is due. No database or email here, so the reminders,
 * the staff page and the tests all follow the same rules. Dates are "YYYY-MM-DD" in New York.
 */
export type FundraiserState = {
  id: string; title: string; kind: Kind; status: string; paused: boolean;
  createdOn: string; changesOn: string | null; submittedOn: string | null; approvedOn: string | null; publishedOn: string | null; endedOn: string | null;
  eventDate: string | null; orderDeadline: string | null; advisorOkOn: string | null;
  collectedCents: number; goalCents: number; payments: number; unfulfilled: number;
  /** It has sent us photos from its event. */ photosSent?: boolean; /** It has told us one thing it would change. */ feedbackSent?: boolean;
  /** One club's part of a shared event, counted in tickets. */ event?: { sold: number; goal: number; /** "Main Rink at 6 PM" */ where: string; /** The day we need to know who's coming with them. */ advisorBy?: string; /** We have that person's phone. */ named?: boolean };
};
export type ClubState = {
  teamId: string; name: string; projectEnd: string;
  highSchool: boolean; advisorEmail: string | null; advisorDecision: string | null; advisorDecidedOn: string | null; advisorChecks: boolean;
  /** The school said yes to online payments. Nothing goes live without it. */ schoolOk: boolean;
  joinedOn: string; activatedOn: string | null; remindersOff: boolean;
  /** Ran one on the older site and reported it, before it used Bridge. */ older?: boolean; fundraisers: FundraiserState[];
};

const DAY = 86_400_000;
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
export const addDays = (date: string, days: number) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
const latest = (...dates: (string | null | undefined)[]) => dates.filter((d): d is string => !!d).sort().pop() ?? null;

/**
 * Two kinds of fundraiser. We run a Fundraiser, such as ice skating fundraiser, and each club's part of it is a Team Fundraiser: its
 * own page, its own tickets, its own total. A club can also plan its own, which is a solo fundraiser.
 */
/** A solo fundraiser counts once this many people have paid. */
export const COUNTS_AT = 5;
type Tally = Pick<FundraiserState, "payments"> & { event?: { sold: number; goal: number } };
/** It has done enough to count, whether or not it's closed. A Team Fundraiser counts at its ticket goal, which is set on the Fundraiser. */
export const reached = (f: Tally) => (f.event ? f.event.sold >= f.event.goal : f.payments >= COUNTS_AT);
/** It counts toward the project's goal, which also waits until it's closed. */
export const counts = (f: Tally & Pick<FundraiserState, "status">) => f.status === "ended" && reached(f);
/** Why a closed one doesn't count. */
export const shortBy = (f: Tally) => (f.event ? `Sold ${f.event.sold} of the ${f.event.goal} tickets needed to count` : `Closed with ${f.payments} paid. At least ${COUNTS_AT} are needed to count`);

/** How far along it is, in tickets for a shared event and dollars for everything else. */
export const progress = (f: Pick<FundraiserState, "event" | "collectedCents" | "goalCents">) => (f.event ? `${f.event.sold} of ${f.event.goal} tickets` : `${dollars(f.collectedCents)} of ${dollars(f.goalCents)}`);

/** The advisor still has to say yes to the club, or to this fundraiser. */
export const needsAdvisor = (c: ClubState, f: FundraiserState) => c.highSchool && (c.advisorDecision !== "yes" || (c.advisorChecks && !f.advisorOkOn));

/** Signed up for a shared event, but hasn't told us who's coming with the group. */
export const needsPerson = (c: ClubState, f: FundraiserState) => !!f.event && (c.highSchool ? !c.advisorEmail : !f.event.named);

/** Its school still has to say yes to online payments. High schools hear that from their advisor. */
export const needsSchool = (c: ClubState, f: FundraiserState) => !c.schoolOk && !needsAdvisor(c, f);

export type Stage = "stopped" | "setup" | "choosing" | "drafting" | "with-us" | "no-advisor" | "with-advisor" | "with-school" | "ready" | "live" | "to-close" | "finished";
export const STAGE_LABEL: Record<Stage, string> = {
  stopped: "Advisor withdrew approval", setup: "Setting up", choosing: "Choosing an idea", drafting: "Completing the page", "with-us": "Awaiting our review", "no-advisor": "No advisor yet", "with-advisor": "Awaiting advisor approval", "with-school": "School hasn't approved online payments yet",
  ready: "Approved, not live", live: "Live", "to-close": "Ended, not yet closed", finished: "Completed a fundraiser",
};
export type Position = { stage: Stage; waitingOn: "club" | "advisor" | "school" | "us" | null; since: string; fundraiser?: FundraiserState };
const lastDay = (f: FundraiserState) => latest(f.eventDate, f.orderDeadline);

/** The one thing holding a club up. The fundraiser furthest along decides, except that something waiting on us always shows. */
export function position(c: ClubState, today: string): Position {
  const has = (status: string) => c.fundraisers.find((f) => f.status === status);
  if (c.advisorDecision === "no") return { stage: "stopped", waitingOn: "advisor", since: c.advisorDecidedOn ?? c.joinedOn };
  const review = has("in_review"); if (review) return { stage: "with-us", waitingOn: "us", since: review.submittedOn ?? review.createdOn, fundraiser: review };
  const live = has("published");
  if (live) {
    const over = lastDay(live), done = over && over < today;
    return done ? { stage: "to-close", waitingOn: live.event ? "us" : "club", since: over, fundraiser: live } : { stage: "live", waitingOn: null, since: live.publishedOn ?? live.createdOn, fundraiser: live };
  }
  const approved = has("approved");
  if (approved) return c.highSchool && needsPerson(c, approved) ? { stage: "no-advisor", waitingOn: "club", since: approved.createdOn, fundraiser: approved } : needsAdvisor(c, approved) ? { stage: "with-advisor", waitingOn: "advisor", since: approved.submittedOn ?? approved.createdOn, fundraiser: approved }
    : needsSchool(c, approved) ? { stage: "with-school", waitingOn: "school", since: approved.submittedOn ?? approved.createdOn, fundraiser: approved }
    : { stage: "ready", waitingOn: "club", since: latest(approved.approvedOn, approved.advisorOkOn, c.advisorDecidedOn)!, fundraiser: approved };
  const changes = has("changes_requested"); if (changes) return { stage: "drafting", waitingOn: "club", since: changes.changesOn ?? changes.createdOn, fundraiser: changes };
  const draft = has("draft"); if (draft) return { stage: "drafting", waitingOn: "club", since: draft.createdOn, fundraiser: draft };
  const ended = has("ended"); if (ended) return { stage: "finished", waitingOn: null, since: ended.endedOn ?? ended.createdOn, fundraiser: ended };
  if (c.older && !c.activatedOn) return { stage: "finished", waitingOn: null, since: c.joinedOn };
  return c.activatedOn ? { stage: "choosing", waitingOn: "club", since: c.activatedOn } : { stage: "setup", waitingOn: "club", since: c.joinedOn };
}
/** Days a club can sit in one place before staff should look. */
const SLOW: Partial<Record<Stage, number>> = { setup: 5, choosing: 5, drafting: 5, "with-us": 1, "no-advisor": 7, "with-advisor": 4, "with-school": 4, ready: 3, "to-close": 3, stopped: 0 };
export const isStuck = (p: Position, today: string) => p.stage in SLOW && daysBetween(p.since, today) >= SLOW[p.stage]!;

export type Reminder = { key: string; to: "leaders" | "advisor"; subject: string; heading: string; body: string[]; label: string; path: string; /** Can't wait for the two-day gap. */ urgent?: boolean };

/** The latest step reached, so a club that's behind gets one email, not every one it missed. */
const step = (days: number, steps: number[]) => steps.filter((s) => s <= days).pop();
/** Counting down: the nearest mark that has been reached. */
const countdown = (left: number, marks: number[]) => (left < 0 ? undefined : marks.filter((m) => m >= left).sort((a, b) => a - b)[0]);
const inDays = (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);

/** How long after a shared event its clubs can still get their thank-you. */
export const THANKS_FOR = 7;
/** The day after a shared event: what they sold, and a link to send photos unless they already have. */
function thanks(c: ClubState, f: FundraiserState, at: string): Omit<Reminder, "key" | "to"> {
  const e = f.event!, total = `${c.name} sold ${e.sold} ${e.sold === 1 ? "ticket" : "tickets"} and collected ${dollars(f.collectedCents)}.`, closing = "We'll take care of closing your page and finalizing your total.";
  return { subject: `Thank you for coming to ${f.title}`, heading: "Thank you", urgent: true, ...(f.photosSent
    ? { body: [total, `Thank you for sharing your photos with us. ${closing}`], label: "View your results", path: at }
    : { body: [total, `${f.feedbackSent ? "Thank you for your feedback. We'd love to see your photos from the event as well. You can share up to six" : "We'd love to see your photos from the event. You can share up to six, along with one thing you would change"}, and it takes about a minute. ${closing}`], label: "Share your photos", path: `${at}/photos` }) };
}

/** One more ask for photos, a few days later, from a club that hasn't sent any. */
const ASK_AGAIN = 4;
const askAgain = (f: FundraiserState, today: string) => { const days = daysBetween(f.eventDate!, today); return !f.photosSent && days >= ASK_AGAIN && days <= THANKS_FOR; };
export const photosPlease = (title: string, at: string, feedbackSent = false): Omit<Reminder, "key" | "to"> => ({ subject: `Do you have a photo from ${title}?`, heading: "We'd love to see your photos", body: [`If anyone in your club took a photo at ${title}, please share it with us. Even one helps us show supporters what their tickets made possible.`, feedbackSent ? "Thank you for the feedback you've already shared. It helps us plan the next event." : "You can also tell us one thing you would change, which helps us plan the next event."], label: "Share your photos", path: `${at}/photos` });

function leaderReminders(c: ClubState, today: string): Reminder[] {
  const out: Reminder[] = [], home = `/clubs/${c.teamId}`;
  const add = (key: string, r: Omit<Reminder, "key" | "to">) => out.push({ key, to: "leaders", ...r });
  const left = daysBetween(today, c.projectEnd);

  for (const f of c.fundraisers) {
    const at = `${home}/fundraisers/${f.id}`, id = f.id;
    if ((f.status === "approved" || f.status === "published") && needsPerson(c, f) && f.event!.advisorBy && f.eventDate && today < f.eventDate) {
      const by = f.event!.advisorBy, days = daysBetween(today, by), mark = days < 0 ? `late:${step(-days, [1, 3])}` : countdown(days, [0, 2, 5]) ?? (daysBetween(f.createdOn, today) >= 3 ? "first" : undefined), who = c.highSchool ? "an advisor or another adult from your school" : "one person leading your group";
      if (mark !== undefined) add(`${id}:person:${mark}`, { subject: c.highSchool ? `Add your advisor for ${f.title}` : `Add your group lead for ${f.title}`, heading: days < 0 ? "One detail left to confirm" : `Please add a name by ${longDate(by)}`, body: [`${c.name} needs ${who} at ${f.title}. Please add their name${c.highSchool ? ", email address" : ""} and phone number${days < 0 ? " today" : ""}.`, "If you're not sure who to ask, reply to this email and we'll be happy to help."], label: "Add their details", path: at, urgent: days <= 2 });
    }
    if (f.status === "published" && !f.paused) {
      const end = lastDay(f), open = f.publishedOn ? daysBetween(f.publishedOn, today) : 0;
      const raised = f.collectedCents ? `You're at ${progress(f)}.` : "You haven't received any payments yet, which is completely normal before you've reached out to people directly.";
      // We close a shared event for every club, and people who didn't show up aren't orders to hand out. One thank-you is enough.
      if (end && end < today && f.event) {
        add(`${id}:thanks`, thanks(c, f, at));
        if (askAgain(f, today)) add(`${id}:photos`, photosPlease(f.title, at, f.feedbackSent));
        continue;
      }
      if (end && end < today) {
        const n = step(daysBetween(end, today), [1, 4, 8]);
        if (n) add(`${id}:close:${n}`, f.unfulfilled
          ? { subject: `${f.title}: ${f.unfulfilled} ${f.unfulfilled === 1 ? "item" : "items"} left to fulfill`, heading: "A few orders are still waiting", body: [`${f.unfulfilled} ${f.unfulfilled === 1 ? "item hasn't" : "items haven't"} been marked as fulfilled. Please distribute them or contact those supporters, then close the page.`], label: "Open the order list", path: `${at}/orders`, urgent: n === 1 }
          : { subject: `Close ${f.title}`, heading: "Congratulations! One last step.", body: [f.collectedCents ? `${c.name} raised ${dollars(f.collectedCents)}. Thank you.` : "Thank you for organizing this fundraiser.", "Please close the page today to stop new payments."], label: "Close fundraiser", path: at, urgent: n === 1 });
        continue;
      }
      // Orders are in, and the pickup is still ahead.
      if (f.kind === "product" && f.orderDeadline && f.orderDeadline < today) {
        const pickup = f.eventDate ? daysBetween(today, f.eventDate) : null;
        if (pickup === 0) add(`${id}:pickup`, { subject: `Today: distribute orders for ${f.title}`, heading: "Your event is today", body: ["Open your order list on your phone and check supporters off as they pick up their orders."], label: "Open the order list", path: `${at}/orders`, urgent: true });
        else add(`${id}:buy`, { subject: `Orders closed for ${f.title}`, heading: "Orders are in", body: [`Your order list shows exactly how many of each item to purchase${f.eventDate ? ` before ${longDate(f.eventDate)}` : ""}.`, "If you've requested an expense, please wait for our approval before purchasing anything."], label: "View your order list", path: `${at}/orders`, urgent: true });
        continue;
      }
      const sells = f.kind === "product" ? f.orderDeadline : f.eventDate ?? (f.kind === "donation" ? c.projectEnd || null : null);
      const days = sells ? daysBetween(today, sells) : null, mark = days === null ? undefined : countdown(days, [0, 1, 3, 7]);
      const what = f.kind === "ticketed" ? f.title : f.kind === "product" ? `Orders for ${f.title} close` : f.title;
      if (days !== null && mark !== undefined && mark <= 1) add(`${id}:last:${mark}`, f.kind === "ticketed" && days === 0
        ? { subject: `Today: ${f.title}`, heading: "Your event is today", body: ["Your guest list is ready to view on your phone. Guests can still pay at the door using your link or QR code, but please don't accept cash.", raised], label: "Open the guest list", path: `${at}/orders`, urgent: true }
        : { subject: f.kind === "product" ? `${what} ${inDays(days)}` : f.kind === "ticketed" ? `${f.title} is ${inDays(days)}` : `Last chance for ${f.title}`, heading: `Last call`, body: [raised, ...(f.event ? [`Meet at ${f.event.where}. Please confirm transportation with your advisor or group lead and everyone who has a ticket.`] : []), "Follow up with anyone who's still deciding, and share your story once more tonight. We've prepared captions for you to use."], label: "Get final captions", path: `${at}/share`, urgent: true });
      else if (mark === 3 || mark === 7) { if (open >= 2) add(`${id}:left:${mark}`, { subject: `${days} days left for ${f.title}`, heading: `${days} days to go`, body: [raised, "Ask each board member to invite three people. A personal message is more effective than a post."], label: "Get messages to send", path: `${at}/share` }); }
      else {
        const n = step(open, [2, 7, 14]);
        if (n === 2 && f.event && f.event.sold < 5) add(`${id}:five`, { subject: `Your first five tickets for ${f.title}`, heading: "Start with your officers", body: [raised, "Ask each officer to get their own ticket and invite one friend. It's easier for friends to say yes once they see who's already going."], label: "Get messages to send", path: `${at}/share` });
        else if (n === 2) add(`${id}:ten`, { subject: `Have you shared your link with ten people?`, heading: "Personal messages work best", body: [raised, "Choose ten people who would be glad to support you and send each one a message. It takes about five minutes."], label: "Get messages to send", path: `${at}/share` });
        else if (n) add(`${id}:week:${n}`, f.kind === "donation"
          ? { subject: n === 14 ? `Ready to finish ${f.title}?` : `One week in: ${f.title}`, heading: n === 14 ? "Ready to finish?" : "One week in", body: [raised, n === 14 ? "If you've reached out to everyone, close the page and we'll finalize your total. You can start another fundraiser afterward." : "Consider sending a friendly reminder this weekend to anyone you haven't heard from."], label: n === 14 ? "Close or continue" : "Get messages to send", path: n === 14 ? at : `${at}/share` }
          : { subject: `How ${f.title} is going`, heading: "Keep up the momentum", body: [raised, "Put up your posters if your school has approved them, and ask each member to message three people."], label: "Get posters and captions", path: `${at}/share` });
      }
    }
    // Staff can finish the event before this goes out, and the club still hears from us.
    if (f.status === "ended" && f.event && f.eventDate && f.eventDate < today && daysBetween(f.eventDate, today) <= THANKS_FOR) {
      add(`${id}:thanks`, thanks(c, f, at));
      if (askAgain(f, today)) add(`${id}:photos`, photosPlease(f.title, at, f.feedbackSent));
    }
    if (f.status === "approved" && !needsAdvisor(c, f) && !needsSchool(c, f)) {
      const n = step(daysBetween(latest(f.approvedOn, f.advisorOkOn, c.advisorDecidedOn) ?? today, today), [1, 3, 6]);
      if (n) add(`${id}:publish:${f.approvedOn}:${n}`, { subject: `${f.title} is ready to publish`, heading: "You're approved and ready to publish", body: ["Your fundraiser has received every approval it needs. Publish it to get your link and posters right away."], label: "Publish it", path: at });
    }
    if ((f.status === "approved" || f.status === "in_review") && needsAdvisor(c, f) && !needsPerson(c, f) && f.submittedOn) {
      const n = step(daysBetween(f.submittedOn, today), [3, 6]);
      if (n) add(`${id}:ask-advisor:${f.submittedOn}:${n}`, { subject: "Your advisor hasn't responded yet", heading: "A quick reminder may help", body: [`We've emailed ${c.advisorEmail ?? "your advisor"}, and ${f.title} can't be published without their approval. Asking in person is often quicker than another email, and it takes them about a minute to respond.`], label: "Get a message to send", path: at });
    }
    if ((f.status === "approved" || f.status === "in_review") && needsSchool(c, f) && f.submittedOn) {
      const n = step(daysBetween(f.submittedOn, today), [1, 4, 8]);
      if (n) add(`${id}:ask-school:${f.submittedOn}:${n}`, { subject: f.event ? `Has your school approved ${f.title}?` : "Has your school approved online payments?", heading: "One approval left", body: [`${f.title} can't be published until your school ${f.event ? "approves it" : "approves online payments"}. Your advisor or student activities office can help, and we've prepared a message you can send.`, `If you've already received approval, please confirm it ${f.event ? "on your page" : "in your club details"}.`], label: "Get the message", path: at });
    }
    if (f.status === "changes_requested") {
      const n = step(daysBetween(f.changesOn ?? f.createdOn, today), [2, 5]);
      if (n) add(`${id}:changes:${f.changesOn}:${n}`, { subject: `One change requested for ${f.title}`, heading: "One change requested", body: ["We left a note on your fundraiser. Once you've made the change, resubmit it and we'll review it again."], label: "View the note", path: at });
    }
    if (f.status === "draft") {
      const n = step(daysBetween(f.createdOn, today), [2, 5, 10]);
      if (n) add(`${id}:draft:${n}`, { subject: `Finish ${f.title}`, heading: "Your page is almost there", body: [f.eventDate ? `Your fundraiser is scheduled for ${longDate(f.eventDate)}, and we've drafted most of your page. Review the details and submit it to confirm your club's spot.` : "We've drafted most of your page, and it still needs a date. Choose one, which you can change later, then submit your page to confirm your club's spot."], label: "Finish your page", path: `${at}/edit` });
    }
  }
  const active = c.fundraisers.some((f) => !["ended", "cancelled"].includes(f.status));
  if (!active && left >= 7) {
    // Once a club has finished one, reminders stop. Asking for another is a person's job.
    if (c.fundraisers.some((f) => f.status === "ended")) return out;
    if (!c.activatedOn) {
      const n = step(daysBetween(c.joinedOn, today), [1, 4, 9]);
      if (n) add(`setup:${n}`, { subject: `${c.name}: finish setting up your club`, heading: "Welcome! One quick step.", body: ["Share a few details about your school, and we'll recommend fundraisers that are a good fit. It takes about two minutes."], label: "Set up your club", path: `${home}/setup` });
    } else {
      const n = step(daysBetween(c.activatedOn, today), [2, 6, 11]);
      if (n) add(`choose:${n}`, { subject: `Choose a fundraiser for ${c.name}`, heading: "Not sure where to start?", body: ["We recommend choosing a date first, then starting with a friends and family campaign, where each member shares your page with ten friends and relatives. It takes about a week, with no cost or venue required."], label: "Get started", path: `${home}/fundraisers/new` });
    }
  }
  return out;
}

function advisorReminders(c: ClubState, today: string): Reminder[] {
  if (!c.advisorEmail || !c.highSchool) return [];
  const f = c.fundraisers.find((x) => ["in_review", "approved"].includes(x.status) && needsAdvisor(c, x) && x.submittedOn);
  if (f) {
    const n = step(daysBetween(f.submittedOn!, today), [2, 5]);
    return n ? [{ key: `${f.id}:advisor:${f.submittedOn}:${n}`, to: "advisor", subject: `${c.name} is waiting for your approval`, heading: `${f.title} needs your approval`, body: [`${c.name} can't publish its fundraiser without your approval. Students never handle funds, and you can withdraw your approval at any time.`, "Please review the page, then approve it. If anything needs to change, let your club know."], label: "Review and respond", path: `/clubs/${c.teamId}/fundraisers/${f.id}` }] : [];
  }
  if (c.advisorDecision || !c.activatedOn) return [];
  const n = step(daysBetween(c.activatedOn, today), [3, 8]);
  return n ? [{ key: `advisor-club:${n}`, to: "advisor", subject: `${c.name} would like to fundraise online`, heading: `${c.name} is waiting for your approval`, body: ["The club would like to raise funds online for one of our projects. Students never handle funds, and nothing is published without your approval.", "It takes about a minute to respond. If your school requires a signed form, reply to this email and attach it."], label: "Answer", path: `/clubs/${c.teamId}` }] : [];
}

export const LEADER_GAP = 2;
/**
 * What to send this club today: at most one email to its leaders and one to its advisor. `sent` holds the keys already
 * sent, and `lastToLeaders` the day of the last one, so ordinary reminders stay at least two days apart.
 */
export function due(c: ClubState, today: string, sent: ReadonlySet<string>, lastToLeaders: string | null): Reminder[] {
  if (c.remindersOff || c.advisorDecision === "no") return [];
  const rested = !lastToLeaders || daysBetween(lastToLeaders, today) >= LEADER_GAP;
  const leaders = lastToLeaders === today ? [] : leaderReminders(c, today).filter((r) => !sent.has(r.key) && (r.urgent || rested));
  const first = leaders.find((r) => r.urgent) ?? leaders[0], advisor = advisorReminders(c, today).find((r) => !sent.has(r.key));
  return [...(first ? [first] : []), ...(advisor ? [advisor] : [])];
}

/** A short text staff can send from Instagram or their phone, and what "Send a reminder" emails. */
export function personalMessage(c: ClubState, p: Position): { text: string; label: string; path: string } {
  const home = `/clubs/${c.teamId}`, f = p.fundraiser, at = f ? `${home}/fundraisers/${f.id}` : home;
  switch (p.stage) {
    case "setup": return { text: `${c.name} is approved! There's a short setup left, then you can choose a fundraiser. Would you like to do it together on a quick call?`, label: "Set up your club", path: `${home}/setup` };
    case "choosing": return { text: `Have you chosen a fundraiser for ${c.name} yet? A friends and family campaign is the easiest place to start. It takes about a week, with no cost or venue. Which date works for you?`, label: "Pick a fundraiser", path: `${home}/fundraisers/new` };
    case "drafting": return { text: f?.status === "changes_requested" ? `${f.title} needs one small change before we can approve it. We left a note on its page.` : `${f?.title ?? "Your page"} is almost ready${f?.eventDate ? ` for ${longDate(f.eventDate)}` : ". It just needs a date"}. Once you submit it, ${c.name}'s spot is confirmed${c.highSchool ? " with your advisor's approval" : ""}.`, label: "Finish your page", path: f?.status === "changes_requested" ? at : `${at}/edit` };
    case "with-us": return { text: `We've received ${f?.title ?? "your fundraiser"} and are reviewing it now.`, label: "Open it", path: at };
    case "no-advisor": return { text: `${c.name} is registered for ${f!.title}! We still need your advisor's name and email${f!.event?.advisorBy ? ` by ${longDate(f!.event.advisorBy)}` : ""}. If you're not sure who to ask, I'm happy to help.`, label: "Add your advisor", path: at };
    case "with-advisor": return { text: `We've approved ${f?.title ?? "your fundraiser"}, and your advisor still needs to approve it. Could you ask them in person today? There's also a message ready to send on its page.`, label: "Ask your advisor", path: at };
    case "with-school": return { text: `We've approved ${f?.title ?? "your fundraiser"}, and your school still needs to ${f?.event ? "approve it" : "approve online payments"}. Have you asked your student activities office? There's a message ready to send on its page.`, label: "Get the message", path: at };
    case "ready": return { text: `${f?.title ?? "Your fundraiser"} is approved and ready to publish. Open its page and select Publish.`, label: "Publish it", path: at };
    case "live": return { text: `${f!.title} is at ${progress(f!)}. Could you text ten people today? We have messages ready for you to use.`, label: "Get messages to send", path: `${at}/share` };
    case "to-close": return f?.event ? { text: `Thank you for coming to ${f.title}! Do you have a photo or two you could share with us?`, label: "Share your photos", path: `${at}/photos` } : { text: `${f?.title ?? "Your fundraiser"} has ended. Congratulations! Please close the page so we can finalize your total.`, label: "Close fundraiser", path: at };
    case "finished": return { text: `${f?.collectedCents ? `You raised ${dollars(f.collectedCents)} for the project!` : `${c.name} finished its fundraiser!`} Thank you for organizing ${f && f.kind !== "donation" ? f.title : "it"} 🧡 What's one thing we could make easier for the next club?`, label: "Open your club", path: home };
    case "stopped": return { text: `Your advisor has asked us to pause. Is there anything they need from us? We'd be happy to speak with them.`, label: "Open your club", path: home };
  }
}

/** After you message a club yourself, give it this long before it shows as stuck again. */
export const CHECK_BACK = 5;
/** The same news as a direct message, with a hello. The first one welcomes them, and a school that's slow gets an offer of help. */
export function directMessage(c: ClubState, p: Position, to: { first: string; date: string | null; months: string; welcomed: boolean }) {
  const hi = to.first ? ` ${to.first}` : "", m = personalMessage(c, p);
  if (!to.welcomed && ["setup", "choosing"].includes(p.stage)) return { ...m, text: `Hi${hi}! So glad ${c.name} is joining us 🧡 ${to.date ? `I have you down for ${longDate(to.date)}. Does that still work?` : `What date are you considering for your ${to.months} fundraiser?`}` };
  if (p.stage === "with-advisor" || p.stage === "with-school") return { ...m, text: `Hey${hi}, I saw ${c.name} is waiting on ${p.stage === "with-advisor" ? "advisor approval" : p.fundraiser?.event ? "your school's approval" : "your school's approval for online payments"}. Would a message you can forward ${p.stage === "with-advisor" ? "to your advisor" : "to them"} help? There's one ready here:` };
  return { ...m, text: `Hey${hi}! ${m.text}` };
}
