import type { ChatEvent } from "./chats.ts";
import type { Round } from "./commit.ts";
import { dollars, longDate } from "./domain.ts";
import { counts } from "./follow-up.ts";
import type { Season } from "./reminders.ts";

/** What to post in a group chat: a welcome for a Fundraiser's clubs, then three posts for the week. Friday's only uses finished fundraisers and verified money. */
export function groupPosts(s: Season | null, rounds: Round[], today: string, next: Pick<ChatEvent, "title" | "eventDate" | "joinBy" | "ticketGoal"> | null = null) {
  const all = s?.clubs.flatMap((t) => t.state.fundraisers) ?? [], month = today.slice(0, 7), done = all.filter((f) => counts(f) && f.endedOn?.startsWith(month)).length;
  const raised = s?.clubs.reduce((n, t) => n + t.collectedCents, 0) ?? 0, running = rounds.some((r) => today >= r.from && today <= r.closed);
  const joining = !!next && today <= next.joinBy, officers = next ? Math.ceil(next.ticketGoal / 5) : 0, share = `If ${officers} ${officers === 1 ? "officer sells" : "officers each sell"} 5 tickets, your club will reach its goal of ${next?.ticketGoal}.`;
  return [
    ...(next ? [{ day: "Welcome", about: "pin this when you start the chat", text: `Welcome, everyone! 🧡 This chat is for clubs taking part in our ${next.title} on ${longDate(next.eventDate)}. Each club has its own ticket page and aims to sell ${next.ticketGoal} tickets, and friends and family are welcome.${joining ? ` Please register by ${longDate(next.joinBy)}, and ask your advisor this week.` : ""} To start, reply with your club's name and how many people you think will come!` }] : []),
    { day: "Monday", about: "one thing to do", text: next ? `Happy Monday! 🧡 ${next.title} is ${longDate(next.eventDate)}. ${joining ? `${share} Please choose who's taking part this week. If your club hasn't joined yet, registration is open until ${longDate(next.joinBy)}.` : `${share} Who's selling 5 this week?`} Is there anything we can help with?` : running ? "Happy Monday! 🧡 This week, please text your link to ten people who'd love to support you. We have messages ready for you in Bridge. Is there anything we can help with?" : "Happy Monday! 🧡 This week, please confirm your fundraiser date in Bridge. If you're still choosing, what would help?" },
    { day: "Wednesday", about: "share ideas", text: next ? "How are you getting the word out about your tickets? Share your flyer or one thing that's worked well so far 👀" : "What are you planning at your school? Share your flyer or one thing that's worked well so far 👀" },
    { day: "Friday", about: "celebrate", text: next ? "Thank you for all your work this week! 🎉 Shoutout to [club, once they say it's okay] for [what they did]. How many tickets has your club sold so far?" : done ? `We've finished ${done} ${done === 1 ? "fundraiser" : "fundraisers"} this month and raised ${dollars(raised)} for the lab so far! 🎉 Shoutout to [club, once they say it's okay] for [what they did].` : `${raised ? `We've raised ${dollars(raised)} for the lab so far! 🎉 ` : "Thank you for all the planning this week! 🎉 "}Shoutout to [club, once they say it's okay] for [what they did].` },
  ];
}
