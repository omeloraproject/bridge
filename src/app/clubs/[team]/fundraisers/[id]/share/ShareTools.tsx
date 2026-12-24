"use client";
import { useState } from "react";
import { Button, Notice, SectionTitle, SegmentedControl } from "@omelora/sunrise";
import { download, file, type FileKind, type Sources } from "@/components/graphics/canvas";
import { DesignCanvas } from "@/components/graphics/DesignCanvas";
import { PaletteSwatches } from "@/components/graphics/PaletteSwatches";
import { palettesFor, settle, type Design, type FormatId } from "@/graphics";

export function CopyText({ text, label, single = false }: { text: string; label?: string; single?: boolean }) {
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied("yes"); } catch { setCopied("no"); } setTimeout(() => setCopied(null), 2500); };
  return (
    <div className={`flex gap-4 rounded-2xl bg-muted p-5 ${single ? "items-center justify-between" : "flex-col sm:flex-row sm:justify-between"}`}>
      <div className="min-w-0">{label ? <p className="mb-1.5 text-base font-medium">{label}</p> : null}<p className="whitespace-pre-line break-words text-base leading-relaxed text-foreground">{text}</p></div>
      <Button variant="outline" size="sm" className="shrink-0 self-start" aria-label={`Copy ${label ?? "link"}`} onClick={copy}><span aria-live="polite">{copied === "yes" ? "Copied" : copied === "no" ? "Select and copy it" : "Copy"}</span></Button>
    </div>
  );
}

const SHAPES = { poster: "Letter paper, ready to print", portrait: "4:5", story: "9:16" } as const, LABELS = { poster: "Poster", portrait: "Instagram post", story: "Story" } as const;
type Shape = keyof typeof SHAPES;
const STYLES = { "poster-photo": "Photo", "poster-type": "Big type" } as const;
/** The engine's color that's closest to the one the club picked for its page. */
const START: Record<string, string> = { blue: "sky", green: "forest", plum: "grape", clay: "coral", ink: "paper" };

/** Clubs get the fundraiser design only. The words come from their page, so a poster can't say something different. */
export function Posters({ text, photo, accent, slug }: { text: Record<string, string>; photo: string | null; accent: string; slug: string }) {
  const [format, setFormat] = useState<Shape>("poster"), [style, setStyle] = useState<string>(photo ? "poster-photo" : "poster-type"), [color, setColor] = useState(START[accent] ?? "sky");
  const [problems, setProblems] = useState<string[]>([]), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  const sources: Sources = photo ? { cover: { url: photo } } : {};
  const design: Design = settle({ v: 1, template: "fundraiser", format: format as FormatId, layout: style, palette: color, background: style === "poster-type" ? "sunrise" : "plain", decor: "none", text, photos: photo ? { photo: { asset: "cover" } } : {} });
  const save = async (kind: FileKind) => { setBusy(true); setFailed(false); try { download(await file(design, sources, kind), `${slug}-${format}.${kind}`); } catch (e) { console.error(e); setFailed(true); } finally { setBusy(false); } };
  return (
    <section className="flex flex-col gap-5">
      <div><SectionTitle>Posters and graphics</SectionTitle><p className="mt-1 text-base text-muted-foreground">Already filled in with your details and QR code.</p></div>
      <div className="flex flex-wrap gap-x-8 gap-y-3">
        <SegmentedControl options={Object.entries(LABELS).map(([value, label]) => ({ value, label }))} value={format} onValueChange={(v) => setFormat(v as Shape)} />
        {photo ? <SegmentedControl options={Object.entries(STYLES).map(([value, label]) => ({ value, label }))} value={style} onValueChange={setStyle} /> : null}
      </div>
      <div className="flex flex-col items-start gap-6 sm:flex-row sm:gap-10">
        <DesignCanvas design={design} sources={sources} scale={0.7} onProblems={setProblems} label={`${LABELS[format]} for ${text.title}, with a QR code to ${text.link}`} className="max-w-[380px] rounded-xl border border-border" />
        <div className="flex flex-col items-start gap-3">
          <p className="text-base text-muted-foreground">{SHAPES[format]}</p>
          <div role="group" aria-label="Colors" className="mb-2 flex max-w-[21rem] flex-wrap gap-2.5"><PaletteSwatches palettes={palettesFor(design.background)} value={design.palette} onChange={setColor} /></div>
          {format === "poster" ? <Button size="lg" disabled={busy} onClick={() => void save("pdf")}>Download PDF</Button> : null}
          <Button size="lg" variant={format === "poster" ? "outline" : "primary"} disabled={busy} onClick={() => void save("png")}>Download image</Button>
          <p className="max-w-[34ch] text-base text-muted-foreground">{format === "poster" ? "Ask your school before you hang these up. Scan the code once yourself first." : "Add your link in the caption, your bio, or a link sticker."}</p>
          {failed || problems.length ? <Notice tone="error">{failed ? "We couldn't draw this one. Refresh the page and try again." : problems.join(" ")}</Notice> : null}
        </div>
      </div>
    </section>
  );
}
