"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Clapperboard, Plus } from "lucide-react";
import { Button, buttonClasses, EmptyState, Input, Notice, SectionTitle, SegmentedControl, StatusBadge, Textarea, cn } from "@omelora/sunrise";
import { FORMATS } from "@/graphics";
import { byDate, dayLabel, KINDS, permissionProblem, reorder, STATE_LABEL, stateOf, type Asset, type Kind, type Post } from "@/lib/marketing/domain";
import { Dialog } from "./Dialog";
import { PhotoPicker } from "./PhotoPicker";
import { api, assetUrl, coverOf, message, prepare, previewUrl } from "./client";

/** Stories and printed posters never show up on the profile. */
const onProfile = (p: Post) => p.kind !== "design" || p.format === "portrait" || p.format === "square";
const typeOf = (p: Post) => (p.kind === "design" ? FORMATS[p.format].label.replace(" or Reel cover", "") : KINDS[p.kind]);

export function Planner({ posts, library, today }: { posts: Post[]; library: Asset[]; today: string }) {
  const router = useRouter(), [open, setOpen] = useState<string | null>(null), [adding, setAdding] = useState(false), [error, setError] = useState(""), [moved, setMoved] = useState<Record<string, Pick<Post, "plannedOn" | "plannedTime">>>({}), [dragging, setDragging] = useState<string | null>(null), [over, setOver] = useState<string | null>(null), [busy, setBusy] = useState(false);
  // Show a move right away. Bridge's answer replaces it, or puts it back if it didn't save.
  const list = useMemo(() => posts.map((p) => (moved[p.id] ? { ...p, ...moved[p.id] } : p)), [posts, moved]);
  const dated = list.filter((p) => p.plannedOn).sort((a, b) => byDate(b, a)), grid = dated.filter(onProfile), queue = [...dated].reverse().filter((p) => p.status !== "published"), loose = list.filter((p) => !p.plannedOn && p.status !== "published"), late = queue.filter((p) => p.plannedOn! < today);
  const apply = async (moves: { id: string; plannedOn: string | null; plannedTime: string | null }[]) => {
    if (!moves.length) return; setError(""); setBusy(true); setMoved(Object.fromEntries(moves.map((m) => [m.id, m])));
    try { await api("plan", "PATCH", { moves }); router.refresh(); } catch (e) { setMoved({}); setError(message(e)); } finally { setBusy(false); }
  };
  const swap = (id: string, target: string) => apply(reorder(grid, id, target));
  /** The next post in the grid that can still move, up for later or down for sooner. */
  const beside = (id: string, by: 1 | -1) => { const line = grid.filter((p) => p.status !== "published"), i = line.findIndex((p) => p.id === id); return i < 0 ? undefined : line[i + by]; };
  const chosen = list.find((p) => p.id === open);
  const shift = (p: Post) => { const later = beside(p.id, -1), sooner = beside(p.id, 1); return { later: later && (() => swap(p.id, later.id)), sooner: sooner && (() => swap(p.id, sooner.id)) }; };

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-4"><p className="max-w-[60ch] text-base text-muted-foreground">Bridge doesn&apos;t post for you. When the day comes, download the picture, copy the caption, and post it on Instagram.</p>
        <Button variant="outline" onClick={() => setAdding(true)}><Plus className="mr-2 h-4 w-4" aria-hidden="true" />Add a photo or reel</Button></div>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {late.length ? <Notice tone="warning">{late.length === 1 ? `"${late[0].title}" was planned for ${dayLabel(late[0].plannedOn!)}.` : `${late.length} posts are past their day.`} Did you post {late.length === 1 ? "it" : "them"}? Open {late.length === 1 ? "it" : "each one"} to mark it published or pick a new day.</Notice> : null}
      {!list.length ? <EmptyState title="Nothing planned yet" description="Make a graphic in the Studio, or add something you've already posted to see how your profile looks." action={<Link href="/marketing/studio" className={buttonClasses({ size: "md" })}>Go to the Studio</Link>} /> : (
        <div className="grid gap-x-14 gap-y-12 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
          <section className="flex flex-col gap-4"><div><SectionTitle>Your Instagram</SectionTitle><p className="mt-1 text-base text-muted-foreground">Newest first, cropped the way Instagram shows it. Drag a post to trade days.</p></div>
            {grid.length ? <ul className={cn("grid grid-cols-3 gap-[3px] overflow-hidden rounded-xl border border-border bg-border", busy && "opacity-70")}>{grid.map((p) => { const fixed = p.status === "published", state = stateOf(p); return (
              <li key={p.id} className="bg-background"><button type="button" onClick={() => setOpen(p.id)} draggable={!fixed && !busy} aria-label={`${p.title}, ${STATE_LABEL[state]}, ${dayLabel(p.plannedOn!, p.plannedTime)}`}
                onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", p.id); setDragging(p.id); }} onDragEnd={() => { setDragging(null); setOver(null); }}
                onDragOver={(e) => { if (dragging && !fixed && dragging !== p.id) { e.preventDefault(); setOver(p.id); } }} onDragLeave={() => setOver(null)} onDrop={(e) => { e.preventDefault(); const id = dragging; setDragging(null); setOver(null); if (id && !fixed) void swap(id, p.id); }}
                className={cn("relative block aspect-[3/4] w-full overflow-hidden bg-muted focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-ring", !fixed && "cursor-grab active:cursor-grabbing", dragging === p.id && "opacity-40")}>
                <Cover post={p} />
                {p.kind === "reel" ? <Clapperboard className="absolute right-2 top-2 h-5 w-5 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,.8)]" aria-hidden="true" /> : null}
                {fixed ? null : <span className={cn("absolute inset-x-1.5 bottom-1.5 truncate rounded-md px-1.5 py-1 text-xs font-semibold", state === "draft" ? "bg-white/95 text-neutral-800" : "bg-emerald-700 text-white")}>{dayLabel(p.plannedOn!).replace(/^\w+, /, "")}{state === "draft" ? ", draft" : ""}</span>}
                {over === p.id ? <span className="pointer-events-none absolute inset-0 ring-4 ring-inset ring-primary" /> : null}
              </button></li>); })}</ul> : <p className="text-base text-muted-foreground">Give a post a day and it shows up here.</p>}
          </section>
          <div className="flex min-w-0 flex-col gap-12">
            <section className="flex flex-col gap-4"><SectionTitle>Coming up</SectionTitle>
              {queue.length ? <ol className="flex flex-col">{queue.map((p) => { const { sooner, later } = shift(p); return (
                <li key={p.id} className="flex items-center gap-4 border-b border-border py-3 last:border-0">
                  <button type="button" onClick={() => setOpen(p.id)} className="flex min-w-0 flex-1 items-center gap-4 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"><span className="h-16 w-12 shrink-0 overflow-hidden rounded-md bg-muted"><Cover post={p} /></span>
                    <span className="min-w-0 flex-1"><span className={cn("block text-sm font-medium", p.plannedOn! < today ? "text-amber-800" : "text-muted-foreground")}>{p.plannedOn === today ? `Today${p.plannedTime ? dayLabel(today, p.plannedTime).replace(/^[^,]+,[^,]+/, "") : ""}` : dayLabel(p.plannedOn!, p.plannedTime)}</span><span className="block truncate text-base font-semibold">{p.title}</span><span className="block text-sm text-muted-foreground">{typeOf(p)}</span></span>
                    <StatusBadge status={STATE_LABEL[stateOf(p)]} /></button>
                  {onProfile(p) ? <span className="flex shrink-0"><IconButton label={`Move ${p.title} sooner`} disabled={!sooner || busy} onClick={sooner}><ArrowUp className="h-4 w-4" /></IconButton><IconButton label={`Move ${p.title} later`} disabled={!later || busy} onClick={later}><ArrowDown className="h-4 w-4" /></IconButton></span> : null}
                </li>); })}</ol> : <p className="text-base text-muted-foreground">Nothing has a day yet.</p>}
            </section>
            {loose.length ? <section className="flex flex-col gap-4"><SectionTitle>No day yet</SectionTitle><ul className="grid grid-cols-3 gap-4 sm:grid-cols-4">{loose.map((p) => <li key={p.id}><button type="button" onClick={() => setOpen(p.id)} className="block w-full rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"><span className="block aspect-[3/4] overflow-hidden rounded-lg bg-muted"><Cover post={p} /></span><span className="mt-2 block truncate text-sm font-semibold">{p.title}</span><span className="block text-sm text-muted-foreground">{STATE_LABEL[stateOf(p)]}</span></button></li>)}</ul></section> : null}
          </div>
        </div>
      )}
      {chosen ? <PostDialog key={chosen.id} post={chosen} library={library} onClose={() => setOpen(null)} onDone={(close) => { setMoved({}); router.refresh(); if (close) setOpen(null); }} /> : null}
      {adding ? <AddDialog library={library} today={today} onClose={() => setAdding(false)} onDone={() => { setAdding(false); router.refresh(); }} /> : null}
    </div>
  );
}

function IconButton({ label, ...props }: { label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) { return <button type="button" aria-label={label} title={label} className="grid h-10 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30" {...props} />; }
/* eslint-disable @next/next/no-img-element -- these pictures are private, so they can't go through the image optimizer */
function Cover({ post }: { post: Post }) { return post.hasPreview ? <img src={previewUrl(post)} alt="" draggable={false} className="h-full w-full object-cover" /> : null; }

function PostDialog({ post, library, onClose, onDone }: { post: Post; library: Asset[]; onClose: () => void; onDone: (close?: boolean) => void }) {
  const router = useRouter();
  const [day, setDay] = useState(post.plannedOn ?? ""), [time, setTime] = useState(post.plannedTime ?? ""), [caption, setCaption] = useState(post.caption), [url, setUrl] = useState(post.url ?? ""), [marking, setMarking] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(""), [copied, setCopied] = useState(false);
  const live = post.status === "published", made = post.kind === "design", state = stateOf(post), cover = library.find((a) => a.id === post.coverAssetId), unsure = !live && cover ? permissionProblem(cover) : null;
  const run = async (work: () => Promise<unknown>, close = false) => { setBusy(true); setError(""); try { await work(); onDone(close); } catch (e) { setError(message(e)); } finally { setBusy(false); } };
  const to = (status: string, extra = {}) => api(`posts/${post.id}`, "PATCH", { to: status, ...extra });
  return (
    <Dialog title={post.title} onClose={onClose} wide>
      <div className="grid gap-8 sm:grid-cols-[220px_minmax(0,1fr)]">
        <div className="flex flex-col gap-3"><div className="overflow-hidden rounded-xl bg-muted">{post.hasPreview ? <img src={previewUrl(post)} alt={post.altText || post.title} className="w-full" /> : null}</div><p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground"><StatusBadge status={STATE_LABEL[state]} />{typeOf(post)}</p></div>
        <div className="flex min-w-0 flex-col gap-5">
          {error ? <Notice tone="error">{error}</Notice> : null}{unsure ? <Notice tone="warning">{unsure}</Notice> : null}
          {live ? <p className="text-base">Posted {dayLabel(post.plannedOn!)}.{post.url ? <> <a className="font-medium text-link" href={post.url} target="_blank" rel="noopener noreferrer">See it on Instagram</a></> : null}</p> : (
            <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void run(() => api("plan", "PATCH", { moves: [{ id: post.id, plannedOn: day || null, plannedTime: time || null }] })); }}>
              <div className="grid gap-4 sm:grid-cols-2"><Input id="p-day" type="date" label="Day" value={day} onChange={(e) => setDay(e.target.value)} /><Input id="p-time" type="time" label="Time (optional)" value={time} disabled={!day} onChange={(e) => setTime(e.target.value)} /></div>
              {day !== (post.plannedOn ?? "") || (day && time !== (post.plannedTime ?? "")) ? <div><Button type="submit" size="sm" disabled={busy}>{day ? "Save the new day" : "Take it off the plan"}</Button></div> : null}
            </form>)}
          {made ? <div><p className="text-sm font-medium">Caption</p><p className="mt-1 max-h-56 overflow-y-auto whitespace-pre-line break-words text-base">{post.caption || "None yet."}</p></div>
            : <div className="flex flex-col gap-3"><Textarea id="p-caption" label="Caption" rows={6} maxLength={2200} value={caption} onChange={(e) => setCaption(e.target.value)} />{caption !== post.caption ? <div><Button size="sm" disabled={busy} onClick={() => run(() => api(`posts/${post.id}`, "PUT", { kind: post.kind, title: post.title, caption, altText: post.altText, coverAssetId: post.coverAssetId, version: post.version }))}>{post.status === "approved" ? "Save as a draft" : "Save caption"}</Button></div> : null}</div>}
          <div className="flex flex-wrap gap-3">
            {made ? <Link href={`/marketing/studio/${post.id}`} className={buttonClasses({ variant: state === "draft" ? "primary" : "outline" })}>{live ? "Open" : state === "draft" ? "Open in the Studio" : "Open to download"}</Link> : null}
            {!made && state === "draft" ? <Button disabled={busy || caption !== post.caption} onClick={() => run(() => to("approved"))}>Approve</Button> : null}
            {post.caption ? <Button variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(post.caption); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { setError("Your browser wouldn't copy it. Select the caption and copy it."); } }}><span aria-live="polite">{copied ? "Copied" : "Copy caption"}</span></Button> : null}
            {post.status === "approved" ? <Button disabled={busy} onClick={() => setMarking(true)}>I posted it</Button> : null}
          </div>
          {marking ? <form className="flex flex-col gap-4 rounded-2xl bg-muted p-5" onSubmit={(e) => { e.preventDefault(); void run(() => to("published", { url: url.trim() || undefined }), true); }}><Input id="p-url" label="Link to the post (optional)" placeholder="https://www.instagram.com/p/…" value={url} onChange={(e) => setUrl(e.target.value)} /><div className="flex gap-3"><Button type="submit" disabled={busy}>Mark as published</Button><Button variant="ghost" onClick={() => setMarking(false)}>Not yet</Button></div></form> : null}
          <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-border pt-4 text-base">
            {made ? <button type="button" className="font-medium text-link" disabled={busy} onClick={() => run(async () => { const copy = await api<Post>(`posts/${post.id}`, "PATCH", { copy: true }); router.push(`/marketing/studio/${copy.id}`); })}>Make a copy</button> : null}
            {post.status === "approved" ? <button type="button" className="font-medium text-link" disabled={busy} onClick={() => run(() => to("draft"))}>Back to draft</button> : null}
            {live ? <button type="button" className="font-medium text-link" disabled={busy} onClick={() => run(() => to("approved"))}>It isn&apos;t posted yet</button> : null}
            {post.status === "draft" ? <button type="button" className="font-medium text-destructive" disabled={busy} onClick={() => { if (window.confirm(`Delete "${post.title}" for good? You can't undo this.`)) void run(() => api(`posts/${post.id}`, "DELETE"), true); }}>Delete</button> : null}
          </div>
        </div>
      </div>
    </Dialog>
  );
}

/** For things made outside the Studio: a reel we're filming, or a post that's already up. */
function AddDialog({ library, today, onClose, onDone }: { library: Asset[]; today: string; onClose: () => void; onDone: () => void }) {
  const file = useRef<HTMLInputElement>(null), [live, setLive] = useState(false), [kind, setKind] = useState<Kind>("photo"), [assets, setAssets] = useState(library), [picking, setPicking] = useState(false), [cover, setCover] = useState<{ asset?: string; url: string } | null>(null);
  const [title, setTitle] = useState(""), [caption, setCaption] = useState(""), [day, setDay] = useState(""), [time, setTime] = useState(""), [url, setUrl] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const run = async (work: () => Promise<void>) => { setBusy(true); setError(""); try { await work(); } catch (e) { setError(message(e)); } finally { setBusy(false); } };
  const save = () => run(async () => {
    if (!cover) throw new Error("Add a picture first."); if (!title.trim()) throw new Error("Give it a short name."); if (live && !day) throw new Error("Pick the day it was posted.");
    await api("posts", "POST", { kind, live, title, caption, coverAssetId: cover.asset, preview: await coverOf(cover.url), plannedOn: day || undefined, plannedTime: time || undefined, url: live ? url.trim() || undefined : undefined }); onDone();
  });
  if (picking) return <PhotoPicker assets={assets} onAssets={setAssets} onClose={() => setPicking(false)} onPick={(a) => { setCover({ asset: a.id, url: assetUrl(a.id) }); setPicking(false); }} />;
  return (
    <Dialog title="Add a photo or reel" onClose={onClose}>
      <form className="flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <SegmentedControl options={[{ value: "plan", label: "Still to post" }, { value: "live", label: "Already on Instagram" }]} value={live ? "live" : "plan"} onValueChange={(v) => { setLive(v === "live"); setCover(null); }} />
        <SegmentedControl options={[{ value: "photo", label: "Photo" }, { value: "reel", label: "Reel" }]} value={kind} onValueChange={(v) => setKind(v as Kind)} />
        <div className="flex items-center gap-4">{cover ? <img src={cover.url} alt="" className="h-28 w-[84px] rounded-lg bg-muted object-cover" /> : null}
          <Button variant="outline" disabled={busy} onClick={() => (live ? file.current?.click() : setPicking(true))}>{cover ? "Change picture" : live ? "Upload a screenshot" : kind === "reel" ? "Pick a cover" : "Pick a photo"}</Button>
          <input ref={file} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-label="Upload a screenshot" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void run(async () => { const r = await prepare(f); setCover({ url: r.url }); }); }} /></div>
        <Input id="a-title" label="Short name" value={title} maxLength={120} hint="Only the team sees this." onChange={(e) => setTitle(e.target.value)} />
        <div className="grid gap-4 sm:grid-cols-2"><Input id="a-day" type="date" label={live ? "Day it was posted" : "Day to post (optional)"} max={live ? today : undefined} value={day} onChange={(e) => setDay(e.target.value)} /><Input id="a-time" type="time" label="Time (optional)" disabled={!day} value={time} onChange={(e) => setTime(e.target.value)} /></div>
        {live ? <Input id="a-url" label="Link (optional)" placeholder="https://www.instagram.com/p/…" value={url} onChange={(e) => setUrl(e.target.value)} /> : null}
        <Textarea id="a-caption" label="Caption (optional)" rows={4} maxLength={2200} value={caption} onChange={(e) => setCaption(e.target.value)} />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <div><Button type="submit" disabled={busy}>{busy ? "Saving…" : live ? "Add to the grid" : "Add to the plan"}</Button></div>
      </form>
    </Dialog>
  );
}
