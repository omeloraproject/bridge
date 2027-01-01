"use client";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ImagePlus, RefreshCw } from "lucide-react";
import { Button, Input, Notice, SectionTitle, SegmentedControl, StatusBadge, Textarea, cn } from "@omelora/sunrise";
import { anyBackground, assetsIn, backgroundById, photoBackground, photoBackgroundsFor, SETS, FORMATS, layoutById, layoutsFor, piecesIn, palette, recolored, settle, showPhoto, startCaption, templateById, toneOf, TONES, uploaded, usualStyle, variations, withHints, type Design, type FormatId, type PhotoUse } from "@/graphics";
import { ActionControls, BackgroundThumb, CardControls, SunriseColors } from "@/components/graphics/SunriseColors";
import { DesignCanvas } from "@/components/graphics/DesignCanvas";
import { download, file, forUpload, preview, type FileKind } from "@/components/graphics/canvas";
import { INSTAGRAM_CAPTION, permissionProblem, STATE_LABEL, stateOf, type Asset, type Post } from "@/lib/marketing/domain";
import { api, assetUrl, message, sourcesOf } from "./client";
import { PhotoPicker } from "./PhotoPicker";

export type Start = { template: string; text: Record<string, string>; sourceKind?: string; sourceId?: string; note?: string };
type Work = { design: Design; caption: string; ownCaption: boolean; altText: string; day: string; time: string };
const plain = (s?: string) => (s ?? "").replaceAll("*", "").trim();
const hinted = (d: Design): Design => ({ ...d, text: withHints(templateById(d.template), d.text) });
/** Looks for a design, picked as if the blanks were filled in. */
const looksFor = (d: Pick<Design, "template" | "format" | "text" | "photos">, count: number, seed: number, avoid: string[]) => variations({ ...d, text: withHints(templateById(d.template), d.text) }, { count, seed, avoid }).map((v) => ({ ...v, text: d.text }));
const begin = (s: Start, avoid: string[]): Design => looksFor({ template: s.template, format: templateById(s.template).formats[0], text: s.text, photos: {} }, 1, 1, avoid)[0];

const choice = (on: boolean) => cn("rounded-lg border px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", on ? "border-primary bg-primary-soft text-link" : "border-input hover:bg-muted");
export function Studio({ post: saved, start, library, recent, drive }: { post?: Post; start?: Start; library: Asset[]; recent: string[]; drive: boolean }) {
  const router = useRouter();
  const [post, setPost] = useState(saved ?? null), [assets, setAssets] = useState(library);
  const [work, setWork] = useState<Work>(() => {
    const design = saved?.design ?? begin(start!, recent), first = startCaption(templateById(design.template), design.text);
    return { design, caption: saved?.caption ?? first, ownCaption: !!saved && saved.caption !== first, altText: saved?.altText ?? "", day: saved?.plannedOn ?? "", time: saved?.plannedTime ?? "" };
  });
  const [chosen, setChosen] = useState(!!saved), [round, setRound] = useState(1), [ours, setOurs] = useState(false), [picking, setPicking] = useState<string | null>(null), [cropping, setCropping] = useState<string | null>(null);
  const [openKind, setOpenKind] = useState("");
  const [problems, setProblems] = useState<string[]>([]), [busy, setBusy] = useState(""), [note, setNote] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [clean, setClean] = useState(() => JSON.stringify(work)), dirty = JSON.stringify(work) !== clean, live = post?.status === "published", redrawn = !!post?.redrawn && !live, unsaved = dirty || redrawn;

  const { design } = work, template = templateById(design.template), layout = layoutById(design.layout), sources = useMemo(() => sourcesOf(assets), [assets]);
  const slow = useDeferredValue(design), input = JSON.stringify([slow.template, slow.format, slow.text, slow.photos]);
  const looks = useMemo(() => {
    const list = looksFor(slow, ours ? 24 : 8, round, recent); if (!ours) return list;
    // Someone chose the colors, so everything else changes.
    const seen = new Set<string>(); return list.map((d) => recolored(d, slow.palette)).filter((d) => { const look = `${d.layout}|${d.background}|${d.tone}`; return !seen.has(look) && !!seen.add(look); }).slice(0, 8);
  }, [input, round, recent, ours, ours && slow.palette]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (!dirty) return; const stay = (e: BeforeUnloadEvent) => e.preventDefault(); window.addEventListener("beforeunload", stay); return () => window.removeEventListener("beforeunload", stay); }, [dirty]);

  /** Every change goes through here, so the look always goes with the words and the caption keeps up until someone edits it. */
  const change = useCallback((o: Partial<Design>, pick = false) => {
    if (pick) setChosen(true); setNote(null);
    setWork((w) => {
      let next = { ...(o.palette ? recolored(hinted({ ...w.design, ...o }), o.palette) : settle(hinted({ ...w.design, ...o }))), text: o.text ?? w.design.text };
      // A new photo always shows, even when the look was picked before there was one.
      if (o.photos && Object.keys(o.photos).some((slot) => !w.design.photos[slot])) next = { ...showPhoto(hinted(next)), text: next.text };
      // Until someone picks a look, show the best one for what's there, such as a photo layout once there's a photo.
      if (!chosen && !pick) next = { ...next, ...(({ layout, palette, background, tone, align }) => ({ layout, palette, background, tone, align }))(looksFor(next, 1, 1, recent)[0]) };
      return { ...w, design: next, caption: w.ownCaption ? w.caption : startCaption(templateById(next.template), next.text) };
    });
  }, [chosen, recent]);
  const field = (id: string, value: string) => change({ text: { ...design.text, [id]: value } });
  const place = (slot: string, use: PhotoUse | null) => { const photos = { ...design.photos }; if (use) photos[slot] = use; else delete photos[slot]; change({ photos }); };
  const run = async (what: string, task: () => Promise<string | void>) => { setBusy(what); setNote(null); try { const text = await task(); if (text) setNote({ tone: "success", text }); } catch (e) { setNote({ tone: "error", text: message(e) }); } finally { setBusy(""); } };

  // Other pages need the new version, but only once this one closes. Refreshing here after a first save would swap in a new editor and lose what's being typed.
  const changed = useRef(false);
  useEffect(() => () => { if (changed.current) router.refresh(); }, [router]);

  const title = plain(design.text.title) || plain(design.text.name) || plain(design.text.stat) || template.name;
  async function save(): Promise<Post> {
    const sent = work, data = { kind: "design", title, design, caption: work.caption, altText: work.altText, preview: live ? undefined : await preview(hinted(design), sources), version: post?.version, sourceKind: start?.sourceKind, sourceId: start?.sourceId };
    let next = await api<Post>(post ? `posts/${post.id}` : "posts", post ? "PUT" : "POST", data);
    // Keep the ID right away. If the date doesn't save, trying again must not make a second post.
    setPost(next); if (!post) window.history.replaceState(null, "", `/marketing/studio/${next.id}`);
    if (!live && (sent.day !== (next.plannedOn ?? "") || (sent.day && sent.time !== (next.plannedTime ?? "")))) {
      await api("plan", "PATCH", { moves: [{ id: next.id, plannedOn: sent.day || null, plannedTime: sent.time || null }] });
      next = { ...next, plannedOn: sent.day || null, plannedTime: sent.day ? sent.time || null : null, version: next.version + 1 }; setPost(next);
    }
    setClean(JSON.stringify(sent)); changed.current = true; return next;
  }
  const move = async (to: string, from: Post) => { const next = await api<Post>(`posts/${from.id}`, "PATCH", { to }); setPost(next); changed.current = true; };
  const approve = () => run("approve", async () => {
    if (problems.length) throw new Error(problems.join(" "));
    await move("approved", unsaved || !post ? await save() : post); return work.day ? "Approved and on the plan. Bridge doesn't post it for you, so download it and post it that day." : "Approved. Pick a day for it when you're ready.";
  });
  const missing = [...template.fields.filter((f) => f.required && !design.text[f.id]?.trim()).map((f) => f.label), ...template.photos.filter((s) => s.required && !design.photos[s.id]).map((s) => s.label)];
  // Only the pictures that show, the same ones the server checks.
  const unsure = assetsIn(design).flatMap((id) => { const a = assets.find((x) => x.id === id), p = a && permissionProblem(a); return p ? [p] : []; });
  const name = (format: FormatId) => `${title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "graphic"}-${format}`;
  const get = (kind: FileKind, formats: FormatId[] = [design.format]) => run(kind, async () => {
    if (missing.length) throw new Error(`Fill in ${missing.join(" and ").toLowerCase()} first.`);
    for (const format of formats) download(await file(settle({ ...design, format }), sources, kind), `${name(format)}.${kind}`);
  });
  const toDrive = () => run("drive", async () => { const target = unsaved || !post ? await save() : post, { blob, end } = await forUpload(design, sources), form = new FormData(); form.set("file", blob); form.set("name", `${name(design.format)}.${end}`); const { url } = await api<{ url: string }>(`posts/${target.id}/drive`, "POST", form); setPost({ ...target, driveUrl: url }); return "Saved to Google Drive."; });
  const state = post ? stateOf(post) : null, back = post?.status === "approved" && unsaved;

  const pieces = piecesIn(layout, design.format, hinted(design).text), cards = pieces.filter((p) => p !== "cta");
  // Drawn backgrounds are listed even while a photo covers everything. Picking one moves to a layout that shows it.
  const drawn = anyBackground(design), covered = !layout.backgrounds.length, scenes = photoBackgroundsFor(design), photoNow = photoBackground(design), kind = photoNow && covered ? "photos" : backgroundById(design.background).set ?? "bold", openSet = openKind || kind;
  const thumbs = (list: ReturnType<typeof backgroundById>[], name: string) => <div role="group" aria-label={name} className="flex flex-wrap items-start gap-x-4 gap-y-5">{list.map((b) => <BackgroundThumb key={b.id} background={b} palette={design.palette} on={!covered && b.id === design.background} onPick={() => change({ background: b.id, ...(covered && drawn ? { layout: drawn.layout } : {}) }, true)} />)}</div>;
  return (
    <div className="mx-auto max-w-6xl px-5 pb-24 pt-6 sm:px-10">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0"><p className="text-base"><Link className="font-medium text-link" href="/marketing/studio">Studio</Link></p>
          <h1 className="mt-1 flex flex-wrap items-center gap-3 text-2xl font-semibold tracking-tight"><span className="break-words">{template.name}</span>{state ? <StatusBadge status={STATE_LABEL[state]} /> : null}</h1></div>
        <div className="flex items-center gap-3"><p className="text-sm text-muted-foreground" aria-live="polite">{busy === "save" ? "" : unsaved || !post ? "Not saved yet" : "Saved"}</p>
          <Button variant={post && !unsaved ? "outline" : "primary"} disabled={!!busy || (!!post && !unsaved)} onClick={() => run("save", async () => { await save(); return "Saved."; })}>{busy === "save" ? "Saving…" : back ? "Save as a draft" : "Save"}</Button></div>
      </div>
      <div className="mt-4 flex flex-col gap-3 empty:mt-0">
        {start?.note && !post ? <Notice>{start.note}</Notice> : null}
        {post?.redrawn ? <Notice>{live ? "This post was made with an older look. The preview here uses the closest one we have now, so it won't match what was posted." : "This post was made with an older look, so we picked the closest one we have now. Check it, then save it."}</Notice> : null}
        {live ? <Notice>This is already on Instagram, so the graphic is locked. You can still fix the caption here for your records.</Notice> : back ? <Notice tone="warning">This was approved. Saving your changes makes it a draft again, so someone can check the new version.</Notice> : null}
        {note ? <Notice tone={note.tone}>{note.text}</Notice> : null}
      </div>

      <div className="mt-6 grid gap-x-14 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)]">
        <aside className="flex flex-col gap-4 lg:sticky lg:top-6 lg:order-2 lg:self-start">
          <SegmentedControl options={template.formats.map((f) => ({ value: f, label: FORMATS[f].label.replace(" or Reel cover", "") }))} value={design.format} onValueChange={(v) => !live && change({ format: v as FormatId })} />
          <DesignCanvas design={hinted(design)} sources={sources} scale={0.7} label={`Preview of ${title}`} onProblems={setProblems} className="mx-auto max-h-[72dvh] w-auto max-w-full rounded-xl border border-border" />
          <p className="text-center text-sm text-muted-foreground">{FORMATS[design.format].hint}</p>
          {problems.length && !missing.length ? <Notice tone="warning">{problems.join(" ")}</Notice> : null}
        </aside>

        <div className="flex min-w-0 flex-col gap-12">
          <fieldset disabled={live} className="flex min-w-0 flex-col gap-5"><legend className="contents"><SectionTitle>Words</SectionTitle></legend>
            {template.fields.map((f) => { const value = design.text[f.id] ?? "", left = f.max - value.length, props = { id: `f-${f.id}`, label: f.required ? f.label : `${f.label} (optional)`, value, maxLength: f.max, placeholder: f.kind === "date" || !f.example ? undefined : `Example: ${plain(f.example)}`, hint: left < 20 && f.kind !== "date" ? `${left} characters left` : f.id === "title" && layout.id === "caption" ? "Put stars around a few words to give them color: a full classroom in *Kampala*." : f.hint };
              return f.long ? <Textarea key={f.id} rows={3} {...props} onChange={(e) => field(f.id, e.target.value)} /> : <Input key={f.id} type={f.kind === "date" ? "date" : f.kind === "url" ? "url" : "text"} {...props} onChange={(e) => field(f.id, e.target.value)} />; })}
          </fieldset>

          <section className="flex flex-col gap-5"><SectionTitle>{template.photos.length > 1 ? "Photos" : template.photos[0].label}</SectionTitle>
            <div className="flex flex-wrap gap-4">{template.photos.map((s) => { const use = design.photos[s.id], a = use && assets.find((x) => x.id === use.asset); return (
              <div key={s.id} className="w-36">
                <button type="button" disabled={live} onClick={() => (use ? setCropping(cropping === s.id ? null : s.id) : setPicking(s.id))} aria-label={use ? `Change ${s.label.toLowerCase()}` : `Add ${s.label.toLowerCase()}`} aria-expanded={use ? cropping === s.id : undefined}
                  className={cn("grid aspect-square w-full place-items-center overflow-hidden rounded-xl bg-muted text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2", !use && "border-2 border-dashed border-input", cropping === s.id && "ring-2 ring-primary ring-offset-2")}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- private */}
                  {use ? <img src={assetUrl(use.asset, true)} alt={a?.name ?? "Photo"} className={cn("h-full w-full", a?.cutout ? "object-contain" : "object-cover")} /> : <ImagePlus className="h-6 w-6" aria-hidden="true" />}
                </button>
                <p className="mt-2 text-sm font-medium">{s.label}{s.required ? "" : <span className="font-normal text-muted-foreground"> (optional)</span>}</p>
              </div>); })}</div>
            {template.photos.map((s) => s.hint ? <p key={s.id} className="-mt-1 max-w-[60ch] text-base text-muted-foreground">{s.hint}</p> : null)}
            {cropping && design.photos[cropping] ? <Crop key={cropping} use={design.photos[cropping]} onChange={(use) => place(cropping, use)} onReplace={() => setPicking(cropping)} onRemove={() => { place(cropping, null); setCropping(null); }} /> : null}
          </section>

          {live ? null : <section className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><SectionTitle>Look</SectionTitle><Button variant="outline" size="sm" onClick={() => setRound(round + 1)}><RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />Show me others</Button></div>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">{looks.map((d) => { const on = (["layout", "palette", "background", "tone", "align"] as const).every((k) => d[k] === design[k]); return (
              <li key={`${d.layout}|${d.palette}|${d.background}|${d.tone}`}><button type="button" aria-pressed={on} onClick={() => change({ layout: d.layout, palette: d.palette, background: d.background, tone: d.tone, align: d.align }, true)} className={cn("block w-full overflow-hidden rounded-lg transition-transform hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2", on && "ring-2 ring-primary ring-offset-2")}>
                <DesignCanvas design={hinted({ ...d, heading: design.heading, cards: design.cards, styles: design.styles, textSize: design.textSize, signOff: design.signOff })} sources={sources} scale={0.32} label={`${layoutById(d.layout).name}, ${palette(d.palette).name}`} /></button></li>); })}</ul>
            <Adjust design={design} change={(o) => change(o, true)} layout={layout} />
          </section>}

          {live ? null : <section className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><SectionTitle>Sunrise colors</SectionTitle>{ours ? <Button variant="outline" size="sm" onClick={() => setOurs(false)}>Show looks in every color</Button> : null}</div>
            <SunriseColors value={design.palette} onChange={(p) => { setOurs(true); change({ palette: p }, true); }} />
          </section>}

          {live || !cards.length ? null : <section className="flex flex-col gap-5"><SectionTitle>Info cards</SectionTitle><CardControls design={design} shown={cards} onChange={(o) => change(o, true)} /></section>}

          {live || !pieces.includes("cta") ? null : <section className="flex flex-col gap-5"><SectionTitle>Call to action</SectionTitle><ActionControls design={design} usual={usualStyle(layout, design.format, "cta")} onChange={(o) => change(o, true)} /></section>}

          {live || !drawn ? null : <section className="flex flex-col gap-5"><SectionTitle>Background</SectionTitle>
            <div role="group" aria-label="Kind of background" className="flex flex-wrap gap-2">{[...(scenes.length ? [{ id: "photos", name: "Your photos" }] : []), ...SETS].map((k) => <button key={k.id} type="button" aria-pressed={k.id === openSet} className={choice(k.id === openSet)} onClick={() => setOpenKind(k.id)}>{k.name}</button>)}</div>
            {openSet === "photos" ? <>
              {scenes.some((b) => b.ready) ? <div role="group" aria-label="Photo background" className="flex flex-wrap items-start gap-x-4 gap-y-5">{scenes.filter((b) => b.ready).map((b) => { const on = photoNow?.id === b.id; return <button key={b.id} type="button" aria-pressed={on} onClick={() => change({ layout: b.layout, tone: b.tone }, true)} className="w-[88px] rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                <span aria-hidden="true" className={cn("block overflow-hidden rounded-lg", on && "ring-2 ring-primary ring-offset-2")}><DesignCanvas design={hinted({ ...design, layout: b.layout, tone: b.tone })} sources={sources} scale={0.2} label="" /></span><span className="mt-1.5 block text-sm leading-snug">{b.name}</span></button>; })}</div> : null}
              {scenes.some((b) => !b.ready) ? <p className="text-base text-muted-foreground">{scenes.some((b) => b.ready) ? "Add a second photo to make a collage." : "Add a photo to use it as the background."}</p> : null}
            </> : thumbs(drawn.list.filter((b) => b.simple && b.set === openSet), "Background")}
            {drawn.list.some((b) => !b.simple) ? <details open={!covered && !backgroundById(design.background).simple && !uploaded(design.background) ? true : undefined}><summary className="mb-5 w-fit cursor-pointer text-base font-medium">More backgrounds</summary>{thumbs(drawn.list.filter((b) => !b.simple), "More backgrounds")}</details> : null}
            {covered ? null : <div><Button variant="outline" size="sm" onClick={() => setPicking("background")}>{uploaded(design.background) ? "Change your picture" : "Use your own picture"}</Button></div>}
          </section>}

          <section className="flex flex-col gap-5"><SectionTitle>Caption</SectionTitle>
            <Textarea id="caption" label="What to say under the post" rows={8} maxLength={INSTAGRAM_CAPTION} value={work.caption} hint={`${work.caption.length.toLocaleString("en-US")} of 2,200. We started it from your words. Change anything you like.`} onChange={(e) => { setNote(null); setWork({ ...work, caption: e.target.value, ownCaption: true }); }} />
            <Textarea id="alt" label="Describe the picture (optional)" rows={2} maxLength={1000} value={work.altText} hint="People who can't see the post hear this read aloud. Paste it into Instagram under Accessibility." onChange={(e) => { setNote(null); setWork({ ...work, altText: e.target.value }); }} />
            <div><CopyButton text={work.caption} /></div>
          </section>

          <section className="flex flex-col gap-5"><SectionTitle>Finish</SectionTitle>
            {live ? null : <div className="grid gap-4 sm:grid-cols-2"><Input id="day" type="date" label="Day to post (optional)" value={work.day} onChange={(e) => { setNote(null); setWork({ ...work, day: e.target.value }); }} /><Input id="time" type="time" label="Time (optional)" disabled={!work.day} value={work.time} onChange={(e) => { setNote(null); setWork({ ...work, time: e.target.value }); }} /></div>}
            {missing.length ? <p className="text-base text-muted-foreground">Still needed: {missing.join(", ").toLowerCase()}.</p> : null}
            {unsure.map((p) => <Notice key={p} tone="warning">{p} You can keep working, but it can&apos;t be approved yet.</Notice>)}
            <div className="flex flex-wrap gap-3">
              {post?.status === "approved" && !unsaved ? <Button variant="outline" disabled={!!busy} onClick={() => run("draft", async () => { await move("draft", post); return "It's a draft again."; })}>Back to draft</Button>
                : live ? null : <Button size="lg" disabled={!!busy || missing.length > 0 || unsure.length > 0} onClick={approve}>{busy === "approve" ? "Checking…" : "Approve"}</Button>}
              {design.format === "poster" ? <Button size="lg" variant="outline" disabled={!!busy} onClick={() => get("pdf")}>{busy === "pdf" ? "Making it…" : "Download PDF"}</Button> : <Button size="lg" variant="outline" disabled={!!busy} onClick={() => get("jpg")}>{busy === "jpg" ? "Making it…" : "Download for Instagram"}</Button>}
              <Button size="lg" variant="ghost" disabled={!!busy} onClick={() => get("png")}>{busy === "png" ? "Making it…" : "Large PNG"}</Button>
              {template.formats.length > 1 ? <Button size="lg" variant="ghost" disabled={!!busy} onClick={() => get("png", template.formats)}>Every size</Button> : null}
              {drive ? <Button size="lg" variant="ghost" disabled={!!busy || missing.length > 0} onClick={toDrive}>{busy === "drive" ? "Saving…" : "Save to Google Drive"}</Button> : null}
            </div>
            {post?.driveUrl ? <p className="text-base"><a className="font-medium text-link" href={post.driveUrl} target="_blank" rel="noopener noreferrer">Open it in Google Drive</a></p> : null}
          </section>
        </div>
      </div>
      {picking ? <PhotoPicker kind={picking === "background" ? "background" : "photo"} assets={assets} onAssets={setAssets} onClose={() => setPicking(null)} onPick={(a) => {
        if (picking === "background") change({ background: `asset:${a.id}:${a.tone ?? "light"}` }, true); else { place(picking, { asset: a.id }); setCropping(null); }
        setPicking(null);
      }} /> : null}
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState<string | null>(null);
  return <Button variant="outline" size="sm" disabled={!text.trim()} onClick={async () => { try { await navigator.clipboard.writeText(text); setDone("Copied"); } catch { setDone("Select it and copy it"); } setTimeout(() => setDone(null), 2500); }}><span aria-live="polite">{done ?? "Copy caption"}</span></Button>;
}

/** Tap the part of the photo that matters. It stays in view whatever shape the photo ends up in. */
function Crop({ use, onChange, onReplace, onRemove }: { use: PhotoUse; onChange: (u: PhotoUse) => void; onReplace: () => void; onRemove: () => void }) {
  const x = use.x ?? 0.5, y = use.y ?? 0.42, nudge = (dx: number, dy: number) => onChange({ ...use, x: Math.min(1, Math.max(0, x + dx)), y: Math.min(1, Math.max(0, y + dy)) });
  return (
    <div className="flex flex-col gap-5 rounded-2xl bg-muted p-5 sm:flex-row sm:items-start">
      <button type="button" aria-label="Choose what stays in view. Use the arrow keys to move the dot." className="relative block w-fit shrink-0 cursor-crosshair overflow-hidden rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        onClick={(e) => { if (!e.detail) return; const r = e.currentTarget.getBoundingClientRect(); onChange({ ...use, x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }); }}
        onKeyDown={(e) => { const by = { ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, -0.05], ArrowDown: [0, 0.05] }[e.key]; if (by) { e.preventDefault(); nudge(by[0], by[1]); } }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- private */}
        <img src={assetUrl(use.asset, true)} alt="" className="max-h-52 max-w-full" draggable={false} />
        <span aria-hidden="true" className="pointer-events-none absolute h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-primary/40 shadow-[0_0_0_1px_rgba(0,0,0,.4)]" style={{ left: `${x * 100}%`, top: `${y * 100}%` }} />
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <p className="text-base">Tap the most important part, like a face. It stays in view.</p>
        <label className="flex flex-col gap-2 text-sm font-medium">Zoom<input type="range" min={1} max={3} step={0.05} value={use.zoom ?? 1} onChange={(e) => onChange({ ...use, zoom: Number(e.target.value) })} className="w-full accent-primary" /></label>
        <div className="flex gap-3"><Button size="sm" variant="outline" onClick={onReplace}>Replace</Button><Button size="sm" variant="ghost" onClick={onRemove}>Remove</Button></div>
      </div>
    </div>
  );
}

function Adjust({ design, change, layout }: { design: Design; change: (o: Partial<Design>) => void; layout: ReturnType<typeof layoutById> }) {
  const group = (label: string, children: React.ReactNode) => <div role="group" aria-label={label} className="flex flex-col gap-2.5"><p className="text-sm font-medium">{label}</p><div className="flex flex-wrap gap-2">{children}</div></div>;
  const photo = [...(layout.photos ?? []), ...(layout.extras ?? [])].some((slot) => design.photos[slot]);
  // Our snow painting always keeps its words in the middle.
  const usual = templateById(design.template).centered, middle = (layout.middle || usual) && !(layout.backgrounds.length && backgroundById(design.background).centered), now = usual ? design.align ?? "center" : design.align ?? "left";
  return (
    <details className="group rounded-2xl bg-muted p-5">
      <summary className="cursor-pointer text-base font-medium">Adjust this look</summary>
      <div className="mt-5 flex flex-col gap-6">
        {group("Layout", layoutsFor(hinted(design)).map((l) => <button key={l.id} type="button" aria-pressed={l.id === design.layout} className={choice(l.id === design.layout)} onClick={() => change({ layout: l.id })}>{l.name}</button>))}
        {photo ? group("Photo color", TONES.map((t) => { const on = toneOf(design) === t.id; return <button key={t.id} type="button" aria-pressed={on} className={choice(on)} onClick={() => change({ tone: t.id })}>{t.name}</button>; })) : null}
        {middle ? group("Word position", ([["left", "On the left"], ["center", "Centered"]] as const).map(([id, name]) => <button key={id} type="button" aria-pressed={now === id} className={choice(now === id)} onClick={() => change({ align: id })}>{name}</button>)) : null}
        {group("Headline font", ([[undefined, "Goes with the layout"], ["display", "Sora"], ["caps", "INTER CAPITALS"]] as const).map(([id, name]) => <button key={name} type="button" aria-pressed={design.heading === id} className={choice(design.heading === id)} onClick={() => change({ heading: id })}>{name}</button>))}
        <label className="flex max-w-sm flex-col gap-2 text-sm font-medium">Headline size<input type="range" min={0.7} max={1.2} step={0.05} value={design.textSize ?? 1} onChange={(e) => change({ textSize: Number(e.target.value) })} className="w-full accent-primary" /></label>
      </div>
    </details>
  );
}
