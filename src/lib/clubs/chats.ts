import "server-only";
import type { SharedEvent } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { GROUP_CHAT_URL, HIGH_SCHOOL_CHAT_URL } from "@/lib/urls";
import { openProjects, read, str, today } from "./records";

/** `id` is empty for a chat clubs are sent that nobody has added to the list yet. `sentTo` is who gets it when they register, and `events` is the Fundraisers it was picked for. */
export type Chat = { id: string; name: string; region: string; year: string; link: string; notes: string; sentTo: string[]; events: string[] };
/** A Fundraiser that hasn't happened yet. */
export type ChatEvent = Pick<SharedEvent, "id" | "title" | "status" | "eventDate" | "joinBy" | "ticketGoal" | "projectIds" | "chatUrl">;
export const comingUp = (): Promise<ChatEvent[]> => prisma.sharedEvent.findMany({ where: { status: { in: ["draft", "open"] } }, orderBy: { eventDate: "asc" }, select: { id: true, title: true, status: true, eventDate: true, joinBy: true, ticketGoal: true, projectIds: true, chatUrl: true } });
const https = (v: string) => (/^https:\/\//.test(v) ? v : "");
export const sameLink = (url: string) => url.replace(/\/+$/, "").toLowerCase();
/** Such as 2026-27. A school year starts in July. */
export const schoolYear = (day = today()) => { const y = Number(day.slice(0, 4)) - (Number(day.slice(5, 7)) < 7 ? 1 : 0); return `${y}-${String(y + 1).slice(2)}`; };

/** Every group chat we've made, the ones new clubs are sent first. The chats themselves live on Instagram, so this is our list of them. */
export async function groupChats(): Promise<{ chats: Chat[]; joined: number; events: ChatEvent[] }> {
  const [rows, open, events, said] = await Promise.all([
    read("Team Chats"), openProjects(), comingUp(),
    prisma.clubRegistration.findMany({ where: { status: "approved", inGroupChat: true, teamId: { not: null } }, select: { teamId: true }, distinct: ["teamId"] }),
  ]);
  const chats: Chat[] = rows.filter((r) => str(r.fields.Name)).map((r) => ({ id: r.id, name: str(r.fields.Name), region: str(r.fields.Region), year: str(r.fields["School Year"]), link: https(str(r.fields.Link)), notes: str(r.fields.Notes), sentTo: [], events: [] }));
  const send = (link: string, name: string, to: string) => {
    if (!link) return;
    let chat = chats.find((c) => c.link && sameLink(c.link) === sameLink(link));
    if (!chat) chats.push(chat = { id: "", name, region: "", year: "", link, notes: "", sentTo: [], events: [] });
    if (!chat.sentTo.includes(to)) chat.sentTo.push(to);
    return chat;
  };
  // The ones we run come first. Each club gets its fundraiser's chat, or the usual one when nobody has picked.
  for (const e of events) {
    if (e.chatUrl) { send(e.chatUrl, `${e.title} clubs`, e.title)?.events.push(e.id); continue; }
    const theirs = e.projectIds.map((id) => open.find((p) => p.id === id)?.chatUrl || GROUP_CHAT_URL);
    for (const link of new Set(theirs)) send(link, "All clubs", e.title);
  }
  send(HIGH_SCHOOL_CHAT_URL, "High school clubs", "high school clubs");
  // One chat for every project is just "All clubs", whichever setting its link came from.
  const one = new Set(open.map((p) => p.chatUrl || GROUP_CHAT_URL).filter(Boolean)).size <= 1, rest = events.some((e) => e.chatUrl) ? "all other clubs" : "all clubs";
  for (const p of open) send(p.chatUrl, one ? "All clubs" : `${p.name} clubs`, one ? rest : p.name);
  // A project without its own chat uses this one.
  if (!open.length || open.some((p) => !p.chatUrl)) send(GROUP_CHAT_URL, "All clubs", one ? rest : "other projects");
  return { joined: said.length, events, chats: chats.sort((a, b) => Number(!!b.sentTo.length) - Number(!!a.sentTo.length) || b.year.localeCompare(a.year) || a.name.localeCompare(b.name)) };
}
