import type { Shown, ShownSection } from "@/lib/opportunities/schema";

export type Files = Record<string, { name: string; type: string; href: string }>;

/** Someone's answers, to read. What they wrote is only ever shown as text. */
export function WorkView({ sections, files }: { sections: ShownSection[]; files: Files }) {
  return <div className="flex flex-col gap-10">{sections.map((s, i) => (
    <section key={i} className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold tracking-tight">{s.title}{s.audience === "teacher" ? <span className="ml-2 text-base font-normal text-muted-foreground">For teachers</span> : null}</h2>
      <Items items={s.items} files={files} />
    </section>
  ))}</div>;
}

function Items({ items, files }: { items: Shown[]; files: Files }) {
  return <dl className="flex flex-col gap-4">{items.map((i, n) => (
    <div key={n} className="min-w-0">
      <dt className="text-sm font-medium text-muted-foreground">{i.label}</dt>
      <dd className="mt-0.5">
        {i.groups ? <ol className="mt-1 flex flex-col divide-y divide-border border-y border-border">{i.groups.map((g, k) => <li key={k} className="py-4"><p className="mb-2 font-semibold">{g.title}</p><Items items={g.items} files={files} /></li>)}</ol>
          : i.files ? <span className="flex flex-col gap-3">{i.files.map((id) => <FileLink key={id} file={files[id]} />)}</span>
          : i.url ? <a href={i.value} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-base font-medium text-link underline underline-offset-2">{i.value}</a>
          : <span dir="auto" className="block whitespace-pre-line break-words text-base leading-relaxed">{i.value}</span>}
      </dd>
    </div>
  ))}</dl>;
}

export function FileLink({ file }: { file?: Files[string] }) {
  if (!file) return <span className="text-base text-muted-foreground">This file is no longer available.</span>;
  return <a href={file.href} target="_blank" rel="noopener noreferrer" className="inline-flex w-fit flex-col gap-2 text-base font-medium text-link underline underline-offset-2">
    {/* eslint-disable-next-line @next/next/no-img-element -- A private file that only this person can open. */}
    {file.type.startsWith("image/") ? <img src={file.href} alt="" className="max-h-72 max-w-full rounded-xl border border-border object-contain" /> : null}{file.name}
  </a>;
}
