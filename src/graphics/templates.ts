import type { FieldSpec, FormatId, PhotoSpec, Template } from "./types.ts";

/* Fields used by many templates. Examples show in empty boxes and in the picker, never in a finished graphic. */
const title = (label: string, example: string, o: Partial<FieldSpec> = {}): FieldSpec => ({ id: "title", label, example, max: 110, required: true, hint: "Put *stars* around words to highlight them.", ...o });
const body = (example: string, o: Partial<FieldSpec> = {}): FieldSpec => ({ id: "body", label: "Details", example, max: 260, long: true, ...o });
const label = (example: string): FieldSpec => ({ id: "label", label: "Small label", example, max: 32 });
const cta = (example: string, o: Partial<FieldSpec> = {}): FieldSpec => ({ id: "cta", label: "What to do next", example, max: 60, ...o });
const org = (example: string, o: Partial<FieldSpec> = {}): FieldSpec => ({ id: "org", label: "Organization", example, max: 70, ...o });
const where = (example: string, o: Partial<FieldSpec> = {}): FieldSpec => ({ id: "where", label: "Place", example, max: 60, ...o });
const date = (name = "Date", o: Partial<FieldSpec> = {}): FieldSpec => ({ id: "date", label: name, example: "2027-01-23", max: 10, kind: "date", ...o });
const photo = (o: Partial<PhotoSpec> = {}): PhotoSpec => ({ id: "photo", label: "Photo", ...o });
const portrait: PhotoSpec = { id: "photo", label: "Portrait", required: true, hint: "A PNG with a clear background looks best. On an iPhone, hold your finger on the person in a photo, then tap Share to save one." };

const FEED: FormatId[] = ["portrait", "square", "story"], ALL: FormatId[] = ["portrait", "square", "story", "poster"];

export const TEMPLATES: Template[] = [
  {
    id: "opportunity", version: 1, name: "Volunteer opportunity", about: "A way to help that people can sign up for", group: "Volunteering", formats: FEED, dateWords: "Apply by {date}",
    fields: [title("Headline", "Record *storybooks* for young readers"), org("Oppia Foundation"), label("Volunteer"), body("Read one book aloud from home. It takes about an hour, and we'll show you how."), date("Deadline"), cta("Sign up at the link in our bio")],
    photos: [photo()], layouts: ["big-type", "card", "photo-top", "centered", "side-photo", "editorial"],
    caption: "{title}\n\n{body}\n\nWith {org}.\n{when}.\n\n{cta}.",
  },
  {
    id: "project-launch", version: 1, name: "New project", about: "Announce an education project or campaign", group: "Projects", formats: FEED,
    fields: [title("Headline", "We're building a *computer lab* in Nigeria"), label("New project"), body("Students at this learning center share 30 computers. We're building them a lab of their own."), where("Nsukka, Nigeria"), org("Learning center or partner", { label: "Partner", example: "Divine Wounds Orphanage" }), cta("Bring your club in")],
    photos: [photo({ hint: "A real photo of the place or the people works best." })], layouts: ["photo-top", "editorial", "big-type", "side-photo", "card", "centered"],
    caption: "{title}\n\n{body}\n\n{cta}.",
  },
  {
    id: "club-joins", version: 1, name: "Club is fundraising", about: "Welcome a club that just joined a project", group: "Fundraising", formats: FEED,
    fields: [title("Headline", "*Riverside Key Club* is in!"), label("New club"), body("They're holding a bake sale to help build a computer lab for students in Nsukka."), where("Columbus, Ohio"), cta("Bring your club in")],
    photos: [photo({ label: "Club photo" })], layouts: ["big-type", "snapshots", "photo-top", "centered", "side-photo", "editorial"],
    caption: "{title}\n\n{body}\n\n{where}.\n\n{cta}.",
  },
  {
    id: "club-photos", version: 1, name: "Club fundraiser photos", about: "Show a club's fundraiser with one to three photos", group: "Fundraising", formats: FEED,
    fields: [title("Headline", "A whole table of *cookies* for a computer lab"), label("Fundraiser"), body("Thank you to everyone who stopped by.", { max: 180 }), org("Riverside Key Club", { label: "Club" }), where("Columbus, Ohio"), date()],
    photos: [photo({ required: true }), { id: "photo2", label: "Second photo" }, { id: "photo3", label: "Third photo" }], layouts: ["snapshots", "editorial", "photo-top", "side-photo"],
    caption: "{title}\n\n{body}\n\nThank you, {org}.",
  },
  {
    id: "real-photo", version: 1, name: "Real photo", about: "A full photo with only the place and date", group: "Stories", formats: FEED,
    fields: [where("Nsukka, Nigeria", { label: "Place" }), date(), { ...title("Short line (optional)", "New books, new favorites"), required: false, max: 70 }],
    photos: [photo({ required: true, hint: "Use a real photo from our work. Never a made-up one." })], layouts: ["clean", "editorial"],
    caption: "{title}\n\n{where}, {when}.",
  },
  {
    id: "partnership", version: 1, name: "New partner", about: "Announce a confirmed education partnership", group: "Volunteering", formats: FEED,
    fields: [title("Headline", "We're teaming up with *Oppia*"), label("New partner"), body("Together we'll help more students get free lessons in the languages they speak."), org("Oppia Foundation", { label: "Partner's name", required: true }), where("Free online lessons", { label: "What they do" }), cta("See how you can help")],
    photos: [{ id: "logo", label: "Partner's logo", hint: "Only use a logo they've said you can use." }, photo()], layouts: ["partners", "card", "photo-top", "big-type", "editorial"],
    caption: "{title}\n\n{body}\n\n{cta}.",
  },
  {
    id: "team-welcome", version: 1, name: "Welcome someone", about: "Introduce a new team member", group: "People", formats: FEED, echo: "echo",
    fields: [{ id: "name", label: "Name", example: "Amara Okafor", max: 40, required: true }, { id: "role", label: "Role", example: "Volunteer Director", max: 50, required: true }, label("Welcome to the team"), body("Amara will help volunteers find work they care about.", { max: 150 }), { id: "echo", label: "Words behind the photo", example: "Welcome", max: 24 }],
    photos: [portrait], layouts: ["welcome", "spotlight"],
    caption: "Welcome to the team, {name}!\n\n{name} is our new {role}.\n\n{body}",
  },
  {
    id: "volunteer-spotlight", version: 1, name: "Volunteer spotlight", about: "Tell one volunteer's story", group: "People", formats: FEED, echo: "name",
    fields: [{ id: "name", label: "Name", example: "Jonah Reyes", max: 40, required: true }, { id: "role", label: "What they do", example: "Volunteer, Texas", max: 60 }, label("Volunteer spotlight"), { ...title("Quote or headline", "\"I wanted kids to have the books I had.\""), required: false }, body("Jonah has recorded storybooks for young readers since September.", { max: 200 })],
    photos: [portrait], layouts: ["spotlight", "welcome", "editorial"],
    caption: "Meet {name}.\n\n{title}\n\n{body}",
  },
  {
    id: "chapter-spotlight", version: 1, name: "Chapter spotlight", about: "For local chapters, once they launch", group: "People", formats: FEED,
    fields: [title("Chapter", "Houston chapter"), label("Chapter spotlight"), body("What this chapter noticed in its community, and what it's doing about it."), where("Houston, Texas"), date()],
    photos: [photo({ required: true }), { id: "photo2", label: "Second photo" }, { id: "photo3", label: "Third photo" }], layouts: ["snapshots", "photo-top", "editorial", "side-photo"],
    caption: "{title}\n\n{body}\n\n{where}.",
  },
  {
    id: "event", version: 1, name: "Event or AMA", about: "Something with a date and time", group: "Volunteering", formats: ALL,
    fields: [title("Headline", "Ask me anything: *paying for college*"), label("Event"), body("Bring your questions about grants, essays and deadlines.", { max: 180 }), date("Date", { required: true }), { id: "time", label: "Time", example: "7:00 pm Eastern", max: 40 }, where("On Discord"), { id: "name", label: "Speaker", example: "Claire Mendes", max: 40 }, { id: "role", label: "About the speaker", example: "Senior at Rice University", max: 70 }, cta("Link in bio to join")],
    photos: [photo({ label: "Speaker's photo" })], layouts: ["event"],
    caption: "{title}\n\n{body}\n\n{when}, {time}\n{where}\n\n{cta}.",
  },
  {
    id: "awareness", version: 1, name: "Good to know", about: "Explain one thing about education", group: "Stories", formats: FEED,
    fields: [title("Headline", "Why does one computer for eight students *matter*?", { max: 140 }), label("Good to know"), body("When a class shares, most students watch instead of practicing.", { max: 320 }), org("Source", { label: "Source", example: "Where the fact comes from", hint: "Add one whenever you use a number or a fact." })],
    photos: [photo()], layouts: ["card", "big-type", "centered", "editorial"],
    caption: "{title}\n\n{body}\n\nSource: {org}",
  },
  {
    id: "milestone", version: 1, name: "Milestone", about: "One number we've checked", group: "Projects", formats: FEED,
    fields: [{ id: "stat", label: "Number", example: "192", max: 9, required: true, hint: "Only a number you can back up." }, title("What it counts", "students got *new school supplies*", { max: 90 }), label("Because of you"), body("Clubs and volunteers raised the money and packed every bag.", { max: 200 }), org("Counted by", { label: "Where the number comes from", example: "Delivery report, August 2025", required: true, hint: "It shows on the graphic, so people can trust it." }), where("Nsukka, Nigeria")],
    photos: [photo()], layouts: ["number", "number-photo"],
    caption: "{stat} {title}.\n\n{body}",
  },
  {
    id: "delivery", version: 1, name: "Delivery update", about: "Show what arrived, with real photos", group: "Projects", formats: FEED,
    fields: [title("Headline", "The laptops are *here*"), label("Project update"), body("The first laptops reached the learning center this week.", { max: 200 }), where("Nsukka, Nigeria"), date(), org("Divine Wounds Orphanage", { label: "Learning center" })],
    photos: [photo({ required: true }), { id: "photo2", label: "Second photo" }, { id: "photo3", label: "Third photo" }], layouts: ["editorial", "snapshots", "photo-top", "side-photo"],
    caption: "{title}\n\n{body}\n\n{where}, {when}.",
  },
  {
    id: "fundraiser", version: 1, name: "Fundraiser poster", about: "A QR code people can scan to buy or give", group: "Fundraising", formats: ALL, clubs: true,
    fields: [title("Headline", "Movie night for a *computer lab*"), body("Every ticket helps build a lab for students in Nigeria.", { max: 160 }), date(), { id: "time", label: "Time", example: "6:00 pm", max: 30 }, where("Student Center, Room 4"), { id: "before", label: "Words before the date", example: "", hint: "Such as \"Order by\".", max: 24 }, { id: "price", label: "Price", example: "$15", max: 24 }, cta("Scan for tickets"), org("Riverside Key Club", { label: "Club" }), { id: "link", label: "Link for the QR code", example: "https://…", max: 300, kind: "url", required: true, hint: "Scan it with your phone before you print." }, label("Fundraiser")],
    photos: [photo()], layouts: ["poster-photo", "poster-type"],
    caption: "{title}\n\n{body}\n\n{when}\n{where}\n{price}",
  },
  {
    id: "cover", version: 1, name: "Reel or story cover", about: "A clear title over your own video still", group: "Stories", formats: ["story", "portrait"],
    fields: [title("Title", "A day at our *bake sale*", { max: 70 }), label("Behind the scenes"), body("", { label: "Second line", example: "with Riverside Key Club", max: 60, long: false })],
    photos: [photo({ label: "Still from the video" })], layouts: ["cover", "centered", "big-type"],
    caption: "{title}\n\n{body}",
  },
];
export const templateById = (id: string) => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];
export const isTemplate = (id: unknown): id is string => TEMPLATES.some((t) => t.id === id);

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** "Saturday, January 23". The same words on every computer. */
export function longDate(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso); if (!m) return "";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCMonth() === +m[2] - 1 ? `${DAYS[d.getUTCDay()]}, ${MONTHS[+m[2] - 1]} ${+m[3]}` : "";
}
/** Adds the pieces worked out from the date and the link. */
export function fillIn(template: Template, text: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of template.fields) out[f.id] = (text[f.id] ?? "").trim();
  const day = longDate(out.date ?? "");
  if (day) {
    const short = day.split(", ")[1];
    out.when = template.id === "opportunity" ? template.dateWords!.replace("{date}", short) : template.group === "Projects" || template.id === "real-photo" || template.id === "club-photos" ? `${short}, ${out.date.slice(0, 4)}` : `${out.before ? `${out.before} ` : ""}${[day, template.id === "event" ? "" : out.time].filter(Boolean).join(", ")}`;
    out.month = short.split(" ")[0].slice(0, 3); out.day = short.split(" ")[1];
  }
  return out;
}
/** For the preview only: blank required fields show their name, so people see where the words will go. */
export function withHints(template: Template, text: Record<string, string>) {
  const out = { ...text };
  for (const f of template.fields) if (f.required && !out[f.id]?.trim()) out[f.id] = f.kind === "date" ? f.example : f.kind === "url" ? "https://example.org" : f.id === "stat" ? "123" : f.label;
  return out;
}
/** What to say under the post, ready to edit. Lines with nothing filled in are dropped. */
export function startCaption(template: Template, text: Record<string, string>) {
  const have = fillIn(template, text);
  return template.caption.split("\n").flatMap((line) => {
    const asks = [...line.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    if (asks.length && asks.some((id) => !have[id])) return [];
    return [line.replace(/\{(\w+)\}/g, (_, id) => have[id].replaceAll("*", "")).replace(/([.!?])\.$/, "$1")];
  }).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
