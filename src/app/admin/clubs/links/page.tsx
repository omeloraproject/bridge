import { DashboardHeader, DashboardPage, Figures, SectionTitle } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { CopyText } from "@/app/clubs/[team]/fundraisers/[id]/share/ShareTools";
import { staffPage } from "@/lib/clubs/access";
import { askingRound, daysFor, daysText, roundsFor, type Round } from "@/lib/clubs/commit";
import { groupPosts } from "@/lib/clubs/group-posts";
import { longDate, shortDate } from "@/lib/clubs/domain";
import { addDays } from "@/lib/clubs/follow-up";
import { allClubs, links, openProjects, read, str, today } from "@/lib/clubs/records";
import { season } from "@/lib/clubs/reminders";
import { BRIDGE_URL } from "@/lib/urls";
import { markSent } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Send links" };

/** Each stint's first message to a lieutenant governor, before their links. It asks for dates within two weeks, then stops showing. */
const deadline = (r: Round) => addDays(r.asking, 11), dayName = (d: string) => longDate(d).split(", ")[1];
const firstAsk = (name: string, r: Round) => `Hi${name ? ` ${name.split(" ")[0]}` : ""}! We're getting ${r.target} clubs to each run one fundraiser this ${r.name} to build a computer lab in Nigeria. Can you get 3 clubs in your division to pick a date by ${dayName(deadline(r))}? It's all online, and we give them the page, posters and words to send. I'll send you one message with their links. Which 3 should we start with?`;

/** Personal links, grouped by the liaison who can pass them on, with one message for each group. */
export default async function LinksPage() {
  const [, open, s] = await Promise.all([staffPage(), openProjects(), season()]), project = open[0];
  if (!project) return <DashboardPage width="lg"><DashboardHeader title="Send links" description="Open a project for sign-ups to see its links." /></DashboardPage>;
  const [rows, terms, people, clubs, history] = await Promise.all([read("Recruitments"), read("Liaisons History"), read("Liaisons"), allClubs(), read("Teams History")]);
  const joined = new Set(history.filter((h) => links(h.fields.Project).includes(project.id)).flatMap((h) => links(h.fields.Team))), nameOf = new Map(clubs.map((c) => [c.id, c.name]));
  const all = rows.filter((r) => !str(r.fields.Key).startsWith("application:") && links(r.fields.Project).length === 1 && links(r.fields.Project)[0] === project.id && links(r.fields.Team).length === 1 && nameOf.has(links(r.fields.Team)[0]))
    .map((r) => ({ id: r.id, name: nameOf.get(links(r.fields.Team)[0])!, term: links(r.fields["Liaison Term"])[0] ?? "", sentOn: str(r.fields["Distribution Date"]), joined: joined.has(links(r.fields.Team)[0]), url: `${BRIDGE_URL}/join/${project.slug || project.id}?invite=${r.id.slice(3)}` }));
  const groups = [...new Set(all.map((x) => x.term))].map((term) => {
    const list = all.filter((x) => x.term === term);
    const t = terms.find((x) => x.id === term), who = people.find((p) => p.id === links(t?.fields.Liaison)[0]), division = str(t?.fields.Division);
    return { term, name: str(who?.fields.Name), email: str(who?.fields.Email), division: /^\d+$/.test(division) ? `Division ${division}` : division, list: list.sort((a, b) => a.name.localeCompare(b.name)), waiting: list.filter((x) => !x.sentOn && !x.joined) };
  }).sort((a, b) => Number(!a.term) - Number(!b.term) || b.waiting.length - a.waiting.length || a.division.localeCompare(b.division, undefined, { numeric: true }));
  const ask = askingRound(roundsFor(project), today()), about = project.summary || project.name, asking = !!ask && today() <= deadline(ask), dates = daysText(daysFor(project)) || "any day while it's open", posts = groupPosts(s, roundsFor(project), today());
  return (
    <DashboardPage width="lg">
      <DashboardHeader title="Send links" description="Each club has its own link, and its first leader gets in right away. Ask each liaison for 3 clubs first, then send their links. Copy a message, send it yourself, then mark it sent." />
      <Figures large items={[{ label: "Not sent yet", value: String(all.filter((x) => !x.sentOn && !x.joined).length) }, { label: "Sent, not joined", value: String(all.filter((x) => x.sentOn && !x.joined).length) }, { label: "Joined", value: String(all.filter((x) => x.joined).length) }]} />
      <section className="flex flex-col gap-4"><div><SectionTitle>Group chat posts</SectionTitle><p className="mt-1 text-base text-muted-foreground">One each on Monday, Wednesday and Friday. The numbers are today&apos;s. Keep a second adult in the high school chat, and keep personal details out of both.</p></div>
        {posts.map((p) => <details key={p.day}><summary className="cursor-pointer text-base font-medium text-link">{p.day}: {p.about}</summary><div className="mt-4"><CopyText label="Post" text={p.text} /></div></details>)}
      </section>
      {groups.map((g) => {
        const title = g.term ? [g.division, g.name].filter(Boolean).join(", ") || "A liaison" : "Clubs with no liaison";
        return <section key={g.term || "none"} className="flex flex-col gap-4"><div><SectionTitle>{title}</SectionTitle><p className="mt-1 text-base text-muted-foreground">{g.email ? `${g.email} · ` : ""}{g.waiting.length} to send · {g.list.filter((x) => x.joined).length} of {g.list.length} joined</p></div>
          {ask && asking && g.term && g.waiting.length ? <details><summary className="cursor-pointer text-base font-medium text-link">First, ask {g.name || "them"} for 3 clubs</summary><div className="mt-4"><CopyText label="Message to send" text={firstAsk(g.name, ask)} /></div></details> : null}
          {g.waiting.length && g.term ? <><details><summary className="cursor-pointer text-base font-medium text-link">Then send {g.name || "them"} {g.waiting.length} {g.waiting.length === 1 ? "link" : "links"}</summary><div className="mt-4"><CopyText label="Message to send" text={`Hi${g.name ? ` ${g.name.split(" ")[0]}` : ""}! We're Omelora, a student-run nonprofit. ${about} Could you pass these on to your clubs? Each club has its own link, so please send each one only to its club. They pick a day from ${dates} when they sign up. The first fundraiser takes about a week and costs nothing.\n\n${g.waiting.map((x) => `${x.name}: ${x.url}`).join("\n")}`} /></div></details>
            <ActionForm className="items-start" confirm={`Mark ${g.waiting.length} as sent?`} action={async () => { "use server"; return markSent(g.waiting.map((x) => x.id), true); }}><SubmitButton size="sm" variant="secondary">I sent these</SubmitButton></ActionForm></> : null}
          <details><summary className="cursor-pointer text-base font-medium text-link">Each club</summary><ul className="mt-4 flex flex-col gap-5">{g.list.map((x) => <li key={x.id} className="flex flex-col gap-2">
            {x.joined ? <p className="text-base"><strong className="font-medium">{x.name}</strong> joined.</p> : <><CopyText label={x.name} text={`Hi ${x.name}! We're Omelora, a student-run nonprofit. ${about} Want to run a fundraiser with us? The first one takes about a week and costs nothing. You pick a day from ${dates} when you sign up. This link is just for your club: ${x.url}`} />
              <ActionForm className="flex-row flex-wrap items-center gap-3" action={async () => { "use server"; return markSent([x.id], !x.sentOn); }}><SubmitButton size="sm" variant="ghost">{x.sentOn ? "Not sent after all" : "I sent this"}</SubmitButton>{x.sentOn ? <p className="text-base text-muted-foreground">Sent {shortDate(x.sentOn)}</p> : null}</ActionForm></>}
          </li>)}</ul></details>
        </section>;
      })}
    </DashboardPage>
  );
}
