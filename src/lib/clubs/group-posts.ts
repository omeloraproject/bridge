import type { Round } from "./commit.ts";
import { dollars } from "./domain.ts";
import { counts } from "./follow-up.ts";
import type { Season } from "./reminders.ts";

/** The three posts for this week's group chat. Friday's only uses finished fundraisers and verified money. */
export function groupPosts(s: Season | null, rounds: Round[], today: string) {
  const all = s?.clubs.flatMap((t) => t.state.fundraisers) ?? [], month = today.slice(0, 7), done = all.filter((f) => counts(f) && f.endedOn?.startsWith(month)).length;
  const raised = s?.clubs.reduce((n, t) => n + t.collectedCents, 0) ?? 0, running = rounds.some((r) => today >= r.from && today <= r.closed);
  return [
    { day: "Monday", about: "one thing to do", text: running ? "Happy Monday! 🧡 This week, please text your link to ten people who'd say yes to you. The words are ready in Bridge. Stuck on anything?" : "Happy Monday! 🧡 This week, please confirm your fundraiser date in Bridge. If you're still choosing, what would help?" },
    { day: "Wednesday", about: "share ideas", text: "What are you planning at your school? Drop your flyer or share one thing that's worked so far 👀" },
    { day: "Friday", about: "celebrate", text: done ? `We've finished ${done} ${done === 1 ? "fundraiser" : "fundraisers"} this month and raised ${dollars(raised)} for the lab so far! 🎉 Shoutout to [club, once they say it's okay] for [what they did].` : `${raised ? `We've raised ${dollars(raised)} for the lab so far! 🎉 ` : "Thank you for all the planning this week! 🎉 "}Shoutout to [club, once they say it's okay] for [what they did].` },
  ];
}
