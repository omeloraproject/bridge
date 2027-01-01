import { causePhrase, clock, dollars, longDate } from "./domain.ts";

type Facts = { kind: string; title: string; teamName: string; projectName: string; eventDate: string | null; startTime: string | null; location: string | null; orderDeadline: string | null; goalCents: number; fromCents: number | null; link: string };
/** Ready to paste. Only says things the club told us. */
export function captions(f: Facts) {
  const when = f.eventDate ? `${longDate(f.eventDate)}${f.startTime ? ` at ${clock(f.startTime)}` : ""}` : "", price = f.fromCents ? dollars(f.fromCents) : "";
  const helps = causePhrase(f.projectName), to = helps.startsWith("helps ") ? helps.replace("helps ", "to help ") : helps.replace("supports ", "to support ");
  const why = `All proceeds after costs ${helps}.`;
  if (f.kind === "ticketed") return [
    { label: "Instagram", text: `${f.title} is ${when}${f.location ? ` at ${f.location}` : ""}. Tickets start at ${price} and are only available online.\n\n${why}\n\nGet your tickets at the link in our bio.` },
    { label: "Group chat", text: `Hi! ${f.teamName} is hosting ${f.title} on ${when}, and we'd love for you to join us. You can get tickets here: ${f.link}` },
    { label: "Email or newsletter", text: `Join ${f.teamName} for ${f.title} on ${when}${f.location ? ` at ${f.location}` : ""}. Tickets start at ${price} and are only available online. ${why}\n\nGet tickets: ${f.link}` },
  ];
  if (f.kind === "product") return [
    { label: "Instagram", text: `${f.title} is open. Order by ${f.orderDeadline ? longDate(f.orderDeadline) : "the deadline"}, starting at ${price}. All orders are placed online.\n\n${why}\n\nOrder at the link in our bio.` },
    { label: "Group chat", text: `${f.teamName} is taking orders for ${f.title}! Get yours by ${f.orderDeadline ? longDate(f.orderDeadline) : "the deadline"}: ${f.link}` },
    { label: "Last call", text: `Last chance to order from ${f.title}. Orders close ${f.orderDeadline ? longDate(f.orderDeadline) : "soon"}: ${f.link}` },
  ];
  return [
    { label: "Instagram", text: `${f.teamName} is raising ${dollars(f.goalCents)} ${to}. Every contribution makes a difference.\n\nDonate at the link in our bio.` },
    { label: "Friends and family", text: `Hi! My club, ${f.teamName}, is raising ${dollars(f.goalCents)} ${to}. Would you consider giving $10, or any amount you can? ${f.link}` },
    { label: "Thank you", text: `Thank you for supporting ${f.title}! It means so much to ${f.teamName}. If you know someone else who might like to contribute, here's the link: ${f.link}` },
  ];
}
