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

/** A fundraiser counts toward the goal once it's closed and at least this many people paid. */
export const COUNTS_AT = 5;
export const counts = (f: Pick<FundraiserState, "status" | "payments">) => f.status === "ended" && f.payments >= COUNTS_AT;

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
  stopped: "Advisor said stop", setup: "Setting up", choosing: "Picking an idea", drafting: "Filling in the page", "with-us": "Waiting on us", "no-advisor": "No advisor yet", "with-advisor": "Waiting on their advisor", "with-school": "School hasn't said yes to online payments",
  ready: "Approved, not live", live: "Live", "to-close": "Over, not closed", finished: "Finished one",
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

function leaderReminders(c: ClubState, today: string): Reminder[] {
  const out: Reminder[] = [], home = `/clubs/${c.teamId}`;
  const add = (key: string, r: Omit<Reminder, "key" | "to">) => out.push({ key, to: "leaders", ...r });
  const left = daysBetween(today, c.projectEnd);

  for (const f of c.fundraisers) {
    const at = `${home}/fundraisers/${f.id}`, id = f.id;
    if ((f.status === "approved" || f.status === "published") && needsPerson(c, f) && f.event!.advisorBy && f.eventDate && today < f.eventDate) {
      const by = f.event!.advisorBy, days = daysBetween(today, by), mark = days < 0 ? `late:${step(-days, [1, 3])}` : countdown(days, [0, 2, 5]) ?? (daysBetween(f.createdOn, today) >= 3 ? "first" : undefined), who = c.highSchool ? "an advisor or another adult from your school" : "one person leading your group";
      if (mark !== undefined) add(`${id}:person:${mark}`, { subject: c.highSchool ? `Who's your advisor for ${f.title}?` : `Who's leading your group at ${f.title}?`, heading: days < 0 ? "We still need one name" : `One name by ${longDate(by)}`, body: [`${c.name} needs ${who} at ${f.title}. Add their name${c.highSchool ? ", email" : ""} and phone${days < 0 ? " today" : ""}.`, "Not sure who to ask? Reply to this email and we'll help."], label: "Add them", path: at, urgent: days <= 2 });
    }
    if (f.status === "published" && !f.paused) {
      const end = lastDay(f), open = f.publishedOn ? daysBetween(f.publishedOn, today) : 0;
      const raised = f.collectedCents ? `You're at ${progress(f)}.` : "Nobody has paid yet, which is normal before you ask people directly.";
      // We close a shared event for every club, and people who didn't show up aren't orders to hand out. One thank-you is enough.
      if (end && end < today && f.event) {
        add(`${id}:thanks`, { subject: `Thank you for coming to ${f.title}`, heading: "Thank you", body: [`${c.name} sold ${f.event.sold} ${f.event.sold === 1 ? "ticket" : "tickets"} and collected ${dollars(f.collectedCents)}.`, "Got a photo from the event? Reply to this email with one or two. We'll close your page and finish your total."], label: "See what you raised", path: at });
        continue;
      }
      if (end && end < today) {
        const n = step(daysBetween(end, today), [1, 4, 8]);
        if (n) add(`${id}:close:${n}`, f.unfulfilled
          ? { subject: `${f.title}: ${f.unfulfilled} left to hand out`, heading: "A few orders are still waiting", body: [`${f.unfulfilled} ${f.unfulfilled === 1 ? "item hasn't" : "items haven't"} been checked off. Hand them out or write to those buyers, then close the page.`], label: "Open the order list", path: `${at}/orders`, urgent: n === 1 }
          : { subject: `Close ${f.title}`, heading: "Nice work. One last step.", body: [f.collectedCents ? `${c.name} raised ${dollars(f.collectedCents)}. Thank you.` : "Thanks for running this.", "Close the page today so nobody pays late."], label: "Close it", path: at, urgent: n === 1 });
        continue;
      }
      // Orders are in, and the pickup is still ahead.
      if (f.kind === "product" && f.orderDeadline && f.orderDeadline < today) {
        const pickup = f.eventDate ? daysBetween(today, f.eventDate) : null;
        if (pickup === 0) add(`${id}:pickup`, { subject: `Today: hand out ${f.title}`, heading: "Today's the day", body: ["Open the order list on your phone and check people off as they pick up."], label: "Open the order list", path: `${at}/orders`, urgent: true });
        else add(`${id}:buy`, { subject: `Orders closed for ${f.title}`, heading: "Orders are in", body: [`Your list shows exactly how many of each to buy${f.eventDate ? ` before ${longDate(f.eventDate)}` : ""}.`, "If you asked us to cover a cost, wait for our yes before you buy."], label: "See what to buy", path: `${at}/orders`, urgent: true });
        continue;
      }
      const sells = f.kind === "product" ? f.orderDeadline : f.eventDate ?? (f.kind === "donation" ? c.projectEnd || null : null);
      const days = sells ? daysBetween(today, sells) : null, mark = days === null ? undefined : countdown(days, [0, 1, 3, 7]);
      const what = f.kind === "ticketed" ? f.title : f.kind === "product" ? `Orders for ${f.title} close` : f.title;
      if (days !== null && mark !== undefined && mark <= 1) add(`${id}:last:${mark}`, f.kind === "ticketed" && days === 0
        ? { subject: `Today: ${f.title}`, heading: "Today's the day", body: ["Your guest list is ready on your phone. Anyone at the door can still pay with the link or QR code. No cash, please.", raised], label: "Open the guest list", path: `${at}/orders`, urgent: true }
        : { subject: f.kind === "product" ? `${what} ${inDays(days)}` : f.kind === "ticketed" ? `${f.title} is ${inDays(days)}` : `Last chance for ${f.title}`, heading: `Last call`, body: [raised, ...(f.event ? [`Meet at ${f.event.where}. Check that your chaperone and everyone with a ticket know how they're getting there.`] : []), "Text everyone who said \"maybe\", and post your story once more tonight. The words are ready to paste."], label: "Get the last-call words", path: `${at}/share`, urgent: true });
      else if (mark === 3 || mark === 7) { if (open >= 2) add(`${id}:left:${mark}`, { subject: `${days} days left for ${f.title}`, heading: `${days} days to go`, body: [raised, "Ask each board member to bring in three people. A text works better than a post."], label: "Get words to send", path: `${at}/share` }); }
      else {
        const n = step(open, [2, 7, 14]);
        if (n === 2) add(`${id}:ten`, { subject: `Did ten people get your link?`, heading: "Ten texts beat one post", body: [raised, "Pick ten people who'd say yes to you and text each one. It takes about five minutes."], label: "Get words to send", path: `${at}/share` });
        else if (n) add(`${id}:week:${n}`, f.kind === "donation"
          ? { subject: n === 14 ? `Ready to finish ${f.title}?` : `One week in: ${f.title}`, heading: n === 14 ? "Ready to finish?" : "One week in", body: [raised, n === 14 ? "If everyone's been asked, close the page and we'll count it. You can start another one after." : "Give everyone you haven't heard from one friendly nudge this weekend."], label: n === 14 ? "Close it or keep going" : "Get words to send", path: n === 14 ? at : `${at}/share` }
          : { subject: `How ${f.title} is going`, heading: "Keep it moving", body: [raised, "Put up the posters if your school said yes, and ask each member to text three people."], label: "Get posters and words", path: `${at}/share` });
      }
    }
    if (f.status === "approved" && !needsAdvisor(c, f) && !needsSchool(c, f)) {
      const n = step(daysBetween(latest(f.approvedOn, f.advisorOkOn, c.advisorDecidedOn) ?? today, today), [1, 3, 6]);
      if (n) add(`${id}:publish:${f.approvedOn}:${n}`, { subject: `${f.title} is one tap from live`, heading: "You're approved. It isn't live yet.", body: ["Everyone who had to say yes has said yes. Open it and press Publish, and your link and posters are ready right away."], label: "Publish it", path: at });
    }
    if ((f.status === "approved" || f.status === "in_review") && needsAdvisor(c, f) && !needsPerson(c, f) && f.submittedOn) {
      const n = step(daysBetween(f.submittedOn, today), [3, 6]);
      if (n) add(`${id}:ask-advisor:${f.submittedOn}:${n}`, { subject: "Your advisor hasn't answered yet", heading: "Can you ask your advisor in person?", body: [`We've emailed ${c.advisorEmail ?? "your advisor"}, and ${f.title} can't go live without a yes. A quick hello works better than another email. It takes them about a minute.`], label: "Get a message to send", path: at });
    }
    if ((f.status === "approved" || f.status === "in_review") && needsSchool(c, f) && f.submittedOn) {
      const n = step(daysBetween(f.submittedOn, today), [1, 4, 8]);
      if (n) add(`${id}:ask-school:${f.submittedOn}:${n}`, { subject: f.event ? `Has your school approved ${f.title}?` : "Has your school said yes to online payments?", heading: "One yes left to get", body: [`${f.title} can't go live until your school ${f.event ? "approves it" : "is okay with people paying online"}. Ask your advisor or student activities office. There's a message ready to send.`, `Already have a yes? Tell us ${f.event ? "on your page" : "in your club details"} and you're set.`], label: "Get the message", path: at });
    }
    if (f.status === "changes_requested") {
      const n = step(daysBetween(f.changesOn ?? f.createdOn, today), [2, 5]);
      if (n) add(`${id}:changes:${f.changesOn}:${n}`, { subject: `One change left on ${f.title}`, heading: "One small change, then you're set", body: ["We left a note on your fundraiser. Make the change and send it back, and we'll look at it again."], label: "See the note", path: at });
    }
    if (f.status === "draft") {
      const n = step(daysBetween(f.createdOn, today), [2, 5, 10]);
      if (n) add(`${id}:draft:${n}`, { subject: `Finish ${f.title}`, heading: "Your page is almost there", body: [f.eventDate ? `Your day is ${longDate(f.eventDate)}. Most of the page is written for you. Read it over and send it to us, so your club is in.` : "Most of it is written for you. It needs a day. Pick one, even if you change it later, and send it to us, so your club is in."], label: "Finish it", path: `${at}/edit` });
    }
  }
  const active = c.fundraisers.some((f) => !["ended", "cancelled"].includes(f.status));
  if (!active && left >= 7) {
    // Once a club has finished one, reminders stop. Asking for another is a person's job.
    if (c.fundraisers.some((f) => f.status === "ended")) return out;
    if (!c.activatedOn) {
      const n = step(daysBetween(c.joinedOn, today), [1, 4, 9]);
      if (n) add(`setup:${n}`, { subject: `${c.name}: two minutes to finish setup`, heading: "You're in. One quick step.", body: ["Tell us a little about your school and we'll show fundraisers that work there. It takes about two minutes."], label: "Set up your club", path: `${home}/setup` });
    } else {
      const n = step(daysBetween(c.activatedOn, today), [2, 6, 11]);
      if (n) add(`choose:${n}`, { subject: `Pick a fundraiser for ${c.name}`, heading: "Not sure what to pick?", body: ["Pick a day first. Then start with \"Ask your people\". Each member sends one link to ten friends and relatives. It takes a week, costs nothing and needs no room."], label: "Start with this one", path: `${home}/fundraisers/new` });
    }
  }
  return out;
}

function advisorReminders(c: ClubState, today: string): Reminder[] {
  if (!c.advisorEmail || !c.highSchool) return [];
  const f = c.fundraisers.find((x) => ["in_review", "approved"].includes(x.status) && needsAdvisor(c, x) && x.submittedOn);
  if (f) {
    const n = step(daysBetween(f.submittedOn!, today), [2, 5]);
    return n ? [{ key: `${f.id}:advisor:${f.submittedOn}:${n}`, to: "advisor", subject: `${c.name} is waiting for your answer`, heading: `Is ${f.title} okay with your school?`, body: [`${c.name} can't go live until you answer. Students never handle money, and you can stop the club at any time.`, "Look at the page, then say yes. If something needs to change, tell your club."], label: "Look and answer", path: `/clubs/${c.teamId}/fundraisers/${f.id}` }] : [];
  }
  if (c.advisorDecision || !c.activatedOn) return [];
  const n = step(daysBetween(c.activatedOn, today), [3, 8]);
  return n ? [{ key: `advisor-club:${n}`, to: "advisor", subject: `Can ${c.name} raise money online?`, heading: `${c.name} is waiting for your answer`, body: ["The club wants to raise money online for one of our projects. Students never handle money, and nothing goes live before you say yes.", "It takes about a minute. If your school needs a form signed, reply and send it to us."], label: "Answer", path: `/clubs/${c.teamId}` }] : [];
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
    case "setup": return { text: `${c.name} is in! There are two minutes of setup left, then you can pick a fundraiser. Want to do it together on a quick call?`, label: "Set up your club", path: `${home}/setup` };
    case "choosing": return { text: `Have you picked a fundraiser for ${c.name} yet? The easiest is "Ask your people". It takes a week, costs nothing and needs no room. Which day works for you?`, label: "Pick a fundraiser", path: `${home}/fundraisers/new` };
    case "drafting": return { text: f?.status === "changes_requested" ? `${f.title} needs one small change before we can say yes. We left you a note.` : `${f?.title ?? "Your page"} is almost ready${f?.eventDate ? ` for ${longDate(f.eventDate)}` : ". It just needs a day"}. Send it to us and ${c.name} is in${c.highSchool ? " once your advisor says yes" : ""}.`, label: "Finish it", path: f?.status === "changes_requested" ? at : `${at}/edit` };
    case "with-us": return { text: `We have ${f?.title ?? "your fundraiser"} and we're looking at it now.`, label: "Open it", path: at };
    case "no-advisor": return { text: `${c.name} is in for ${f!.title}! We still need your advisor's name and email${f!.event?.advisorBy ? ` by ${longDate(f!.event.advisorBy)}` : ""}. Not sure who to ask? I can help.`, label: "Add your advisor", path: at };
    case "with-advisor": return { text: `We said yes to ${f?.title ?? "your fundraiser"}. Your advisor still needs to approve it. Can you ask them in person today? There's a message ready to send on its page.`, label: "Ask your advisor", path: at };
    case "with-school": return { text: `We said yes to ${f?.title ?? "your fundraiser"}. Now your school needs to ${f?.event ? "approve it" : "be okay with online payments"}. Have you asked your student activities office? There's a message ready to send on its page.`, label: "Get the message", path: at };
    case "ready": return { text: `${f?.title ?? "Your fundraiser"} is approved, but it isn't live yet. Open it and press Publish.`, label: "Publish it", path: at };
    case "live": return { text: `${f!.title} is at ${progress(f!)}. Can you text ten people today? The words are ready to paste.`, label: "Get words to send", path: `${at}/share` };
    case "to-close": return f?.event ? { text: `Thank you for coming to ${f.title}! Got a photo or two you can send us?`, label: "See what you raised", path: at } : { text: `${f?.title ?? "Your fundraiser"} is over. Nice work! Close the page so we can count it.`, label: "Close it", path: at };
    case "finished": return { text: `${f?.collectedCents ? `You raised ${dollars(f.collectedCents)} for the project!` : `${c.name} finished its fundraiser!`} Thank you for organizing ${f && f.kind !== "donation" ? f.title : "it"} 🧡 What's one thing we could make easier for the next club?`, label: "Open your club", path: home };
    case "stopped": return { text: `Your advisor asked us to pause. What do they need from us? We're happy to talk to them.`, label: "Open your club", path: home };
  }
}

/** After you message a club yourself, give it this long before it shows as stuck again. */
export const CHECK_BACK = 5;
/** The same news as a direct message, with a hello. The first one welcomes them, and a school that's slow gets an offer of help. */
export function directMessage(c: ClubState, p: Position, to: { first: string; date: string | null; months: string; welcomed: boolean }) {
  const hi = to.first ? ` ${to.first}` : "", m = personalMessage(c, p);
  if (!to.welcomed && ["setup", "choosing"].includes(p.stage)) return { ...m, text: `Hi${hi}! So glad ${c.name} is joining us 🧡 ${to.date ? `I have you down for ${longDate(to.date)}. Does that still work?` : `What date are you thinking for your ${to.months} fundraiser?`}` };
  if (p.stage === "with-advisor" || p.stage === "with-school") return { ...m, text: `Hey${hi}, I saw ${c.name} is waiting on ${p.stage === "with-advisor" ? "your advisor's yes" : p.fundraiser?.event ? "your school's approval" : "your school's yes to online payments"}. Would a message you can forward ${p.stage === "with-advisor" ? "to your advisor" : "to them"} help? There's one ready here:` };
  return { ...m, text: `Hey${hi}! ${m.text}` };
}
