"use client";
import Link from "next/link";
import { useState } from "react";
import { Row, Rows, SectionTitle, SegmentedControl, StatusBadge } from "@omelora/sunrise";
import { layoutById, TEMPLATES, variations, type Design, type Template } from "@/graphics";
import { DesignCanvas } from "@/components/graphics/DesignCanvas";
import type { Sources } from "@/components/graphics/canvas";
import { dayLabel, STATE_LABEL, stateOf, type Post } from "@/lib/marketing/domain";
import type { Suggestion } from "@/lib/marketing/sources";
import { previewUrl } from "./client";

/** A plain drawing of books in window light, not a photo, so an example never looks like something that really happened. */
const scene = (wall: string, light: string, table: string, books: string[], x: number) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1100"><path fill="${wall}" d="M0 0h900v1100H0z"/><path fill="${light}" d="M${x + 60} 120h170v300h-170zM${x + 260} 120h170v300h-170zM${x + 60} 450h170v240h-170zM${x + 260} 450h170v240h-170z" transform="skewY(-7)" opacity=".85"/><path fill="${table}" d="M0 820h900v280H0z"/>${books.map((hex, i) => `<rect x="${250 + [0, 34, -18, 22, 6][i]}" y="${752 - i * 68}" width="${400 - i * 26}" height="68" rx="5" fill="${hex}"/><rect x="${290 + [0, 34, -18, 22, 6][i]}" y="${776 - i * 68}" width="90" height="8" fill="${light}" opacity=".7"/>`).join("")}</svg>`)}`;
const SCENES = [scene("#8d9b94", "#f3ead6", "#3b2f2a", ["#1f4b3f", "#c4582a", "#e6dcc6", "#24345f", "#9c2436"], 330), scene("#b98f77", "#fbe9cf", "#43262b", ["#24345f", "#e8d9bd", "#7a2438", "#33594d"], 20), scene("#7f8cab", "#eef0f4", "#20263c", ["#d9a441", "#22304f", "#e9e4d8", "#a8412e", "#35604f"], 300)];
const sources: Sources = Object.fromEntries(SCENES.map((url, i) => [`example${i}`, { url }]));
/** Chosen so the previews show a mix of colors and backgrounds. */
const PICK: Record<string, number> = { "real-photo": 2, partnership: 2, "volunteer-spotlight": 2, testimonial: 5, "chapter-spotlight": 8, event: 2, "event-recap": 9, awareness: 8, cover: 2 };
function example(t: Template): Design {
  const text = Object.fromEntries(t.fields.map((f) => [f.id, f.kind === "url" ? "https://example.org/give" : f.example]));
  const list = variations({ template: t.id, format: t.formats[0], text, photos: Object.fromEntries(t.photos.filter((p) => p.id !== "logo").map((p, i) => [p.id, { asset: `example${i % SCENES.length}` }])) }, { count: 6, seed: PICK[t.id] ?? 1 });
  return list.find((d) => d.layout === t.layouts[0]) ?? list[0];
}
const EXAMPLES = new Map(TEMPLATES.map((t) => [t.id, example(t)]));
const GROUPS = ["All", ...new Set(TEMPLATES.map((t) => t.group))];

export function TemplateGrid() {
  const [group, setGroup] = useState("All");
  return (
    <section className="flex flex-col gap-5">
      <SectionTitle>What are you making?</SectionTitle>
      <SegmentedControl options={GROUPS.map((g) => ({ value: g, label: g }))} value={group} onValueChange={setGroup} />
      <ul className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
        {TEMPLATES.filter((t) => group === "All" || t.group === group).map((t) => { const d = EXAMPLES.get(t.id)!; return (
          <li key={t.id}><Link href={`/marketing/studio/new?template=${t.id}`} className="group block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4">
            <div className="aspect-[650/825] overflow-hidden rounded-xl bg-muted"><DesignCanvas design={d} sources={sources} scale={0.42} label={`Example: ${layoutById(d.layout).name}`} className="h-full object-cover transition-transform duration-200 group-hover:scale-[1.03] motion-reduce:transform-none" /></div>
            <p className="mt-3 text-base font-semibold">{t.name}</p><p className="text-sm text-muted-foreground">{t.about}</p>
          </Link></li>
        ); })}
      </ul>
    </section>
  );
}

export function Ideas({ list }: { list: Suggestion[] }) {
  const [all, setAll] = useState(false); if (!list.length) return null;
  return (
    <section className="flex flex-col gap-3"><div><SectionTitle>Ready to post about</SectionTitle><p className="mt-1 text-base text-muted-foreground">From Bridge. Pick one and we&apos;ll fill in what we know.</p></div>
      <Rows>{(all ? list : list.slice(0, 4)).map((s) => <Row key={`${s.kind}:${s.id}`} link={Link} href={`/marketing/studio/new?from=${s.kind}:${s.id}`} title={s.title} text={s.note} side="Make a post" />)}</Rows>
      {list.length > 4 ? <button type="button" className="w-fit text-base font-medium text-link" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${list.length}`}</button> : null}
    </section>
  );
}

export function Recent({ posts }: { posts: Post[] }) {
  if (!posts.length) return null;
  return (
    <section className="flex flex-col gap-5"><SectionTitle>Keep going</SectionTitle>
      <ul className="grid grid-cols-2 gap-5 sm:grid-cols-4">{posts.map((p) => (
        <li key={p.id}><Link href={`/marketing/studio/${p.id}`} className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- private */}
          <div className="aspect-[650/825] overflow-hidden rounded-xl bg-muted">{p.hasPreview ? <img src={previewUrl(p)} alt="" className="h-full w-full object-cover" /> : null}</div>
          <p className="mt-3 truncate text-base font-semibold">{p.title}</p><p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground"><StatusBadge status={STATE_LABEL[stateOf(p)]} />{p.plannedOn ? dayLabel(p.plannedOn) : ""}</p>
        </Link></li>))}</ul>
    </section>
  );
}
