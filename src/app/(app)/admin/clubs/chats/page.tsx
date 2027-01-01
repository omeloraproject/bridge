import { Choice, ChoiceGroup, DashboardPage, Input, QRCode, SectionTitle, Textarea, buttonClasses } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { OpenRow } from "@/components/clubs/OpenRow";
import { Facts } from "@/components/clubs/Facts";
import { TabTitle } from "@/components/clubs/TabTitle";
import { CopyText } from "@/components/clubs/CopyText";
import { staffPage } from "@/lib/clubs/access";
import { groupChats, schoolYear, type Chat, type ChatEvent } from "@/lib/clubs/chats";
import { shortDate } from "@/lib/clubs/domain";
import { roundsFor } from "@/lib/clubs/commit";
import { groupPosts } from "@/lib/clubs/group-posts";
import { openProjects, today } from "@/lib/clubs/records";
import { season } from "@/lib/clubs/reminders";
import { saveChat } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Group chats" };

/** Every group chat we've made, and this week's posts for them. */
export default async function ChatsPage() {
  const [, { chats, joined, events }, open, s] = await Promise.all([staffPage(), groupChats(), openProjects(), season()]), project = open[0], day = today();
  const posts = project ? groupPosts(s, roundsFor(project), day, events.find((e) => e.status === "open" && e.eventDate >= day)) : [];
  return (
    <DashboardPage width="lg">
      <TabTitle>Group chats</TabTitle>
      <section className="flex flex-col gap-4"><div><SectionTitle>Your group chats</SectionTitle>{joined ? <p className="mt-1 text-base text-muted-foreground">{joined} {joined === 1 ? "club" : "clubs"} said they joined when they registered.</p> : null}</div>
        <ul className="sr-rows">
          {chats.map((c) => <li key={c.id || c.link}><OpenRow title={c.name} text={<Facts items={[c.sentTo.length ? `For ${new Intl.ListFormat("en-US").format(c.sentTo)}` : "Not in use", c.region, c.year]} />} side={c.link ? null : "Needs a link"}>
            {c.notes ? <p className="max-w-[70ch] whitespace-pre-line">{c.notes}</p> : null}
            {c.link ? <div className="flex flex-wrap items-center gap-6">
              <QRCode value={c.link} size={132} label={`Code to join ${c.name}`} />
              <div className="flex min-w-0 flex-1 basis-72 flex-col gap-4"><CopyText label="Invite link" text={c.link} /><div><a href={c.link} target="_blank" rel="noopener noreferrer" className={buttonClasses({ variant: "outline" })}>Open in Instagram</a></div></div>
            </div> : null}
            <details><summary className="cursor-pointer text-link">{c.id ? "Edit" : "Add details"}</summary><div className="mt-4"><ChatForm chat={c} events={events} /></div></details>
          </OpenRow></li>)}
          <li><OpenRow title="Add a group chat" text="Create it in Instagram first, then save its invite link here."><ChatForm events={events} /></OpenRow></li>
        </ul>
      </section>
      {posts.length ? <section className="flex flex-col gap-4"><div><SectionTitle>Posts to share</SectionTitle><p className="mt-1 max-w-[70ch] text-base text-muted-foreground">Please keep a second adult in any high school chat, and leave personal details out of every chat.</p></div>
        <ul className="sr-rows">{posts.map((p) => <li key={p.day}><OpenRow title={p.day} text={p.about[0].toUpperCase() + p.about.slice(1)}><CopyText label="Post" text={p.text} /></OpenRow></li>)}</ul>
      </section> : null}
    </DashboardPage>
  );
}

function ChatForm({ chat, events }: { chat?: Chat; events: ChatEvent[] }) {
  const id = chat?.id || (chat ? "sent" : "new");
  return (
    <ActionForm action={saveChat.bind(null, chat?.id ?? "")}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="Name" name="name" id={`chat-name-${id}`} required maxLength={120} defaultValue={chat?.name} />
        <Input label="Invite link" name="link" id={`chat-link-${id}`} type="url" required maxLength={400} placeholder="https://ig.me/j/…" defaultValue={chat?.link} />
        <Input label="Region (optional)" name="region" id={`chat-region-${id}`} maxLength={80} defaultValue={chat?.region} />
        <Input label="School year" name="year" id={`chat-year-${id}`} maxLength={20} defaultValue={chat?.year || schoolYear()} />
      </div>
      {events.length ? <ChoiceGroup legend="Which fundraisers is this chat for?" hint="Clubs are invited to it as soon as they register. A fundraiser without its own chat uses the one for all clubs.">
        {events.map((e) => <Choice key={e.id} multiple name="events" value={e.id} defaultChecked={chat?.events.includes(e.id)}>{e.title}, {shortDate(e.eventDate)}</Choice>)}
        {events.map((e) => <input key={e.id} type="hidden" name="shown" value={e.id} />)}
      </ChoiceGroup> : null}
      <Textarea label="Notes (optional)" name="notes" id={`chat-notes-${id}`} rows={2} maxLength={1000} defaultValue={chat?.notes} />
      <div><SubmitButton pending="Saving…">Save</SubmitButton></div>
    </ActionForm>
  );
}
