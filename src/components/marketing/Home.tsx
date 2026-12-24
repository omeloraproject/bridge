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

/** A drawing, not a photo, so an example never looks like something that really happened. */
const SCENE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1100"><defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="#7fd0ff"/><stop offset="1" stop-color="#ffe3b0"/></linearGradient></defs><path fill="url(#s)" d="M0 0h900v1100H0z"/><circle cx="450" cy="560" r="190" fill="#ffc800"/><path fill="#2fae7a" d="M0 640q230-150 480-20t420-60v540H0z"/><path fill="#0c7a56" d="M0 800q260-140 520 0t380-30v330H0z"/></svg>')}`;
const sources: Sources = { example: { url: SCENE } };
const PICK: Record<string, number> = { opportunity: 5, "club-joins": 2, awareness: 3, "chapter-spotlight": 4, partnership: 6, event: 2, delivery: 3 };
function example(t: Template): Design {
  const text = Object.fromEntries(t.fields.map((f) => [f.id, f.kind === "url" ? "https://example.org/give" : f.example]));
  const list = variations({ template: t.id, format: t.formats[0], text, photos: Object.fromEntries(t.photos.filter((p) => p.required || t.layouts[0].includes("photo") || t.layouts[0] === "cover").map((p) => [p.id, { asset: "example" }])) }, { count: 6, seed: PICK[t.id] ?? 1 });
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
            <div className="aspect-[4/5] overflow-hidden rounded-xl bg-muted"><DesignCanvas design={d} sources={sources} scale={0.42} label={`Example: ${layoutById(d.layout).name}`} className="h-full object-cover transition-transform duration-200 group-hover:scale-[1.03] motion-reduce:transform-none" /></div>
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
          <div className="aspect-[4/5] overflow-hidden rounded-xl bg-muted">{p.hasPreview ? <img src={previewUrl(p)} alt="" className="h-full w-full object-cover" /> : null}</div>
          <p className="mt-3 truncate text-base font-semibold">{p.title}</p><p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground"><StatusBadge status={STATE_LABEL[stateOf(p)]} />{p.plannedOn ? dayLabel(p.plannedOn) : ""}</p>
        </Link></li>))}</ul>
    </section>
  );
}
