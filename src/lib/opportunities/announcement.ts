import { opportunityFor } from "./catalog.ts";

/** Discord won't send anything longer. */
export const DISCORD_LIMIT = 2000;
type Listing = { id: string; activityName: string; description: string; track: string; startDate?: string; endDate?: string; hoursValue?: number; variable?: boolean; spotsAvailable: number; languages: string[] };

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
/** The page on our website people should share. */
export const publicUrl = (site: string, a: { id: string; activityName: string }) => `${site}/activities/${opportunityFor(a.id)?.slug ?? `${slug(a.activityName)}-${a.id}`}`;

const date = (value: string) => { const d = new Date(`${value.slice(0, 10)}T00:00:00Z`); return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }); };

/** A post ready to edit and copy. It never sends itself. Only a real last day is called a deadline. */
export function announcement(a: Listing, site: string): string {
  const role = opportunityFor(a.id), link = publicUrl(site, a);
  if (role) {
    const x = role.announcement;
    return [
      `## ${x.emoji} ${role.title}`, x.hook, "", x.task, "",
      `**Who can join:** ${x.who}`, `**Time:** ${x.time}`, `**Training:** ${x.training}`,
      a.endDate ? `**Last day:** ${date(a.endDate)}` : "**Ongoing:** Join once, then come back for a new assignment whenever you like", "",
      `Read more and join here: ${link}`,
    ].join("\n");
  }
  const facts = [
    a.languages.length ? `**Languages:** ${a.languages.join(", ")}` : null, a.spotsAvailable > 0 ? `**Spots:** ${a.spotsAvailable} remaining` : null, a.variable ? "**Hours:** Based on the time you spend" : a.hoursValue ? `**Hours:** ${a.hoursValue}` : null,
    a.startDate && a.startDate > new Date().toISOString().slice(0, 10) ? `**Starts:** ${date(a.startDate)}` : null, a.endDate ? `**Deadline:** ${date(a.endDate)}` : "**Ongoing:** There's no deadline",
  ].filter(Boolean);
  const top = [`@${a.track || "Education"} Volunteer`, `## ${a.activityName || "New volunteer activity"}`, ""].join("\n"), end = ["", "", ...facts, "", `Read more and join here: ${link}`].join("\n");
  const text = a.description.trim(), room = DISCORD_LIMIT - top.length - end.length - 5;
  return `${top}\n${text.length > room ? `${text.slice(0, room).replace(/\s+\S*$/, "")}…` : text}${end}`;
}
