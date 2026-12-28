import { causePhrase, clock, dollars, longDate } from "./domain.ts";

type Facts = { kind: string; title: string; teamName: string; projectName: string; eventDate: string | null; startTime: string | null; location: string | null; orderDeadline: string | null; goalCents: number; fromCents: number | null; link: string };
/** Ready to paste. Only says things the club told us. */
export function captions(f: Facts) {
  const when = f.eventDate ? `${longDate(f.eventDate)}${f.startTime ? ` at ${clock(f.startTime)}` : ""}` : "", price = f.fromCents ? dollars(f.fromCents) : "";
  const helps = causePhrase(f.projectName), to = helps.startsWith("helps ") ? helps.replace("helps ", "to help ") : helps.replace("supports ", "to support ");
  const why = `Every dollar after costs ${helps}.`;
  if (f.kind === "ticketed") return [
    { label: "Instagram", text: `${f.title} is ${when}${f.location ? ` at ${f.location}` : ""}. Tickets start at ${price}, online only.\n\n${why}\n\nLink in bio to get yours.` },
    { label: "Group chat", text: `Hey! ${f.teamName} is hosting ${f.title} on ${when}. Come with us! Tickets are online only: ${f.link}` },
    { label: "Email or newsletter", text: `Join ${f.teamName} for ${f.title} on ${when}${f.location ? ` at ${f.location}` : ""}. Tickets start at ${price} and are sold online only. ${why}\n\nGet tickets: ${f.link}` },
  ];
  if (f.kind === "product") return [
    { label: "Instagram", text: `${f.title} is open. Order by ${f.orderDeadline ? longDate(f.orderDeadline) : "the deadline"}, starting at ${price}. Orders are online only.\n\n${why}\n\nLink in bio to order.` },
    { label: "Group chat", text: `${f.teamName} is taking orders for ${f.title}! Get yours by ${f.orderDeadline ? longDate(f.orderDeadline) : "the deadline"}: ${f.link}` },
    { label: "Last call", text: `Last chance to order from ${f.title}. Orders close ${f.orderDeadline ? longDate(f.orderDeadline) : "soon"}: ${f.link}` },
  ];
  return [
    { label: "Instagram", text: `${f.teamName} is raising ${dollars(f.goalCents)} ${to}. Any amount helps, and it takes a minute.\n\nLink in bio.` },
    { label: "Friends and family", text: `Hi! My club, ${f.teamName}, is raising ${dollars(f.goalCents)} ${to}. Would you give $10, or whatever you can? ${f.link}` },
    { label: "Thank you", text: `Thank you for giving to ${f.title}! It means a lot to ${f.teamName}. If you know someone else who'd like to help, here's the link: ${f.link}` },
  ];
}
