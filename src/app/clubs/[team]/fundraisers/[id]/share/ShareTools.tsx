"use client";
import { useEffect, useRef, useState } from "react";
import { Button, Checkbox, Notice, SectionTitle, SegmentedControl } from "@omelora/sunrise";
import { draw, FORMATS, STYLES, toPdf, type Format, type PosterData, type Style } from "./poster";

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

export function Posters({ data, slug }: { data: PosterData; slug: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [format, setFormat] = useState<Format>("poster");
  const [style, setStyle] = useState<Style>("photo");
  const key = JSON.stringify(data), wanted = `${format} ${style} ${key}`;
  // Which design the canvas holds. Anything else means a new one is being drawn.
  const [drawn, setDrawn] = useState<{ design: string; failed: boolean } | null>(null);
  const state = drawn?.design !== wanted ? "drawing" : drawn.failed ? "failed" : "ready";
  useEffect(() => {
    let current = true;
    // Drawn off screen first, so switching quickly can't mix two designs.
    const next = document.createElement("canvas");
    draw(next, JSON.parse(key), format, style).then(() => { const c = canvas.current; if (!current || !c) return; c.width = next.width; c.height = next.height; c.getContext("2d")!.drawImage(next, 0, 0); setDrawn({ design: wanted, failed: false }); }).catch((e) => { console.error(e); if (current) setDrawn({ design: wanted, failed: true }); });
    return () => { current = false; };
  }, [key, format, style, wanted]);
  const save = async (kind: "png" | "pdf") => {
    const blob = kind === "pdf" ? await toPdf(canvas.current!) : await new Promise<Blob | null>((done) => canvas.current!.toBlob(done, "image/png"));
    if (!blob) return setDrawn({ design: wanted, failed: true });
    const url = URL.createObjectURL(blob), a = Object.assign(document.createElement("a"), { href: url, download: `${slug}-${format}.${kind}` });
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  return (
    <section className="flex flex-col gap-5">
      <div><SectionTitle>Posters and graphics</SectionTitle><p className="mt-1 text-base text-muted-foreground">Already filled in with your details and QR code.</p></div>
      <div className="flex flex-wrap gap-x-8 gap-y-3">
        <SegmentedControl options={Object.entries(FORMATS).map(([value, f]) => ({ value, label: f.label }))} value={format} onValueChange={(v) => setFormat(v as Format)} />
        <SegmentedControl options={Object.entries(STYLES).map(([value, label]) => ({ value, label }))} value={style} onValueChange={(v) => setStyle(v as Style)} />
      </div>
      <div className="flex flex-col items-start gap-6 sm:flex-row sm:gap-10">
        <canvas ref={canvas} role="img" aria-label={`${FORMATS[format].label} for ${data.title}, with a QR code to ${data.link}`} className="w-full max-w-[380px] rounded-xl border border-border bg-muted" style={{ aspectRatio: `${FORMATS[format].w} / ${FORMATS[format].h}` }} />
        <div className="flex flex-col items-start gap-3">
          <p className="text-base text-muted-foreground">{FORMATS[format].hint}</p>
          {format === "poster" ? <Button size="lg" disabled={state !== "ready"} onClick={() => void save("pdf")}>Download PDF</Button> : null}
          <Button size="lg" variant={format === "poster" ? "outline" : "primary"} disabled={state !== "ready"} onClick={() => void save("png")}>Download image</Button>
          <p className="max-w-[34ch] text-base text-muted-foreground">{format === "poster" ? "Ask your school before you hang these up. Scan the code once yourself first." : "Add your link in the caption, your bio, or a link sticker."}</p>
          {state === "failed" ? <Notice tone="error">We couldn&apos;t draw this one. Refresh the page and try again.</Notice> : null}
        </div>
      </div>
    </section>
  );
}

const TEN = {
  highSchool: ["A parent or guardian", "A grandparent", "An aunt or uncle", "A cousin", "A neighbor", "A family friend", "A coach or tutor", "Your best friend", "Someone in another club", "Someone who said \"maybe\""],
  college: ["Your roommate", "A friend from class", "Someone on your floor", "A friend at another school", "A parent or guardian", "A sibling or cousin", "Someone in another club", "A friend from work", "A friend from high school", "Someone who said \"maybe\""],
};
/** Ten people to text first. Ticks stay on this device only. We never ask for anyone's name. */
export function FirstTen({ id, highSchool, sells, text }: { id: string; highSchool: boolean; sells: boolean; text: string }) {
  const key = `first-ten:${id}`, [done, setDone] = useState<number[]>([]);
  // The server can't know this device's ticks, so they're read after the page loads.
  useEffect(() => { const read = setTimeout(() => { try { setDone(JSON.parse(localStorage.getItem(key) ?? "[]")); } catch {} }); return () => clearTimeout(read); }, [key]);
  const flip = (n: number) => { const next = done.includes(n) ? done.filter((x) => x !== n) : [...done, n]; setDone(next); try { localStorage.setItem(key, JSON.stringify(next)); } catch {} };
  return (
    <section className="flex flex-col gap-4">
      <div><SectionTitle>Text these ten people first</SectionTitle><p className="mt-1 text-base text-muted-foreground" aria-live="polite">{done.length === 10 ? "All ten. Now ask each member to do the same." : done.length ? `${done.length} of 10 done.` : `One at a time works best. ${sells ? "Ask them to come or order." : "Ask them to give what they can."}`}</p></div>
      <CopyText label="What to text" text={text} />
      <ul className="grid gap-x-8 gap-y-1 sm:grid-cols-2">{TEN[highSchool ? "highSchool" : "college"].map((who, n) => <li key={who}><Checkbox name={`ten-${n}`} checked={done.includes(n)} onChange={() => flip(n)}>{who}</Checkbox></li>)}</ul>
    </section>
  );
}
