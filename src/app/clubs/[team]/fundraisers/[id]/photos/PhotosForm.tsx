"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ImagePlus, X } from "lucide-react";
import { Choices, DraftNote, Field, FormAlert, FormIntro, FormPage, FormSection, SubmitArea, useFormDraft } from "@omelora/sunrise/forms";
import { MAX_FEEDBACK, MAX_PHOTO_BYTES, MAX_PHOTOS, PHOTO_SIDE } from "@/lib/clubs/photo-rules";
import { finish, removeSent } from "./actions";

type Photo = { key: string; blob: Blob; preview: string };
const count = (n: number) => `${n} ${n === 1 ? "photo" : "photos"}`;

/** Make a photo small enough to send. Drawing it again also drops hidden details, such as where it was taken. */
async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file), scale = Math.min(1, PHOTO_SIDE / Math.max(image.width, image.height)), canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale);
  const draw = canvas.getContext("2d")!;
  // JPEG has no see-through, which would turn black.
  draw.fillStyle = "#fff"; draw.fillRect(0, 0, canvas.width, canvas.height); draw.drawImage(image, 0, 0, canvas.width, canvas.height); image.close();
  for (const quality of [0.86, 0.7, 0.5]) {
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
    if (blob && blob.size <= MAX_PHOTO_BYTES) return blob;
  }
  throw new Error("Too large");
}

export function PhotosForm({ team, id, about, back, sent }: { team: string; id: string; about: string; back: string; sent: { files: { id: string; src: string }[]; feedback: string } }) {
  const form = useRef<HTMLFormElement>(null), picker = useRef<HTMLInputElement>(null), sending = useRef(false), shown = useRef<Photo[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]), [saved, setSaved] = useState(sent.files), [justSent, setJustSent] = useState(0), already = saved.length + justSent;
  const [busy, setBusy] = useState(""), [opening, setOpening] = useState(false), [error, setError] = useState(""), [photoError, setPhotoError] = useState(""), [done, setDone] = useState(false);
  const room = MAX_PHOTOS - already - photos.length;
  // Photos stay out of the draft on purpose: this may be a shared school computer.
  const draft = useFormDraft({ name: `photos:${id}`, form, state: {}, onRestore: () => {} });
  useEffect(() => { shown.current = photos; }, [photos]);
  useEffect(() => () => shown.current.forEach((p) => URL.revokeObjectURL(p.preview)), []);

  async function add(files: File[]) {
    setError(""); setPhotoError(files.length > room ? `You can send up to ${MAX_PHOTOS} photos, so we added the first ${room}.` : ""); setOpening(true);
    for (const file of files.slice(0, room)) {
      try { const blob = await shrink(file); setPhotos((now) => [...now, { key: crypto.randomUUID(), blob, preview: URL.createObjectURL(blob) }]); }
      catch { setPhotoError(`We couldn't open ${file.name}. Please try a JPG or PNG.`); }
    }
    setOpening(false);
  }
  const remove = (p: Photo) => { setPhotoError(""); URL.revokeObjectURL(p.preview); setPhotos((now) => now.filter((x) => x.key !== p.key)); };

  async function takeBack(x: { id: string }) {
    if (sending.current || !window.confirm("Remove this photo? We'll delete our copy.")) return;
    sending.current = true; setBusy("Removing…"); setPhotoError("");
    try { const result = await removeSent(team, id, x.id); if (result?.error) setPhotoError(result.error); else setSaved((now) => now.filter((y) => y.id !== x.id)); }
    catch { setPhotoError("We couldn't remove that photo. Please check your connection and try again."); }
    finally { sending.current = false; setBusy(""); }
  }

  async function send() {
    if (sending.current || opening) return;
    const data = new FormData(form.current!), feedback = String(data.get("feedback") ?? "");
    if (!photos.length && !already && !feedback.trim()) return setError("Add a photo or tell us one thing you would change.");
    sending.current = true; setError("");
    try {
      // One at a time. Each leaves the list once it's in, so trying again only sends what's left.
      for (const [n, p] of photos.entries()) {
        setBusy(`Sending photo ${n + 1} of ${photos.length}…`);
        const body = new FormData(); body.set("permission", String(data.get("permission") ?? "")); body.set("photo", new File([p.blob], "photo.jpg", { type: "image/jpeg" }));
        const res = await fetch(`/api/clubs/photos/${team}/${id}`, { method: "POST", body, redirect: "manual" });
        if (res.type === "opaqueredirect" || res.status === 401) return setError("You've been signed out. Please sign in again in another tab, then select Send. Your photos are still here.");
        const answer = await res.json().catch(() => null) as { ok?: true; error?: string } | null;
        if (!answer?.ok) return setError(`${answer?.error ?? "We couldn't upload that photo."} ${n ? `${count(n)} sent so far, and the rest are still here.` : "Your photos are still here."}`);
        remove(p); setJustSent((x) => x + 1);
      }
      setBusy("Saving…");
      const result = await finish(team, id, feedback);
      if (result?.error) return setError(result.error);
      draft.clear(); setDone(true); window.scrollTo({ top: 0 });
    } catch {
      setError("We couldn't reach Bridge. Please check your connection and select Send again. Everything that hasn't been sent is still here.");
    } finally { sending.current = false; setBusy(""); }
  }

  if (done) return (
    <FormPage title="Thank you!" description={about} share={false}>
      <FormIntro><p role="status">{already ? `We've received ${count(already)}${already < MAX_PHOTOS ? ", and you can return to this page to send more" : ""}.` : "We've received your feedback."} Thank you for bringing your club together in support of our students.</p><p><Link href={back}>View your results</Link></p></FormIntro>
    </FormPage>
  );
  return (
    <FormPage title="Share your event photos" description={about} share={false}>
      <FormIntro><p>Your photos help us thank your supporters and show other clubs what to look forward to. This takes about a minute.</p></FormIntro>
      {draft.restored ? <DraftNote onClear={() => { draft.clear(); form.current?.reset(); }} /> : null}
      <form ref={form} onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <fieldset disabled={!!busy} className="m-0 min-w-0 border-0 p-0">
          <FormSection>
            <Field label="Photos" description={already ? `You've already sent ${count(already)}. ${room + photos.length > 0 ? `You can send ${room + photos.length} more.` : "That's the most we can accept for one event."}` : `Choose up to ${MAX_PHOTOS}. Group photos and candid moments both work well.`}>{(p) => <div className="flex flex-col gap-3">
              {saved.length ? <ul aria-label="Photos you've sent" className="m-0 grid list-none grid-cols-3 gap-3 p-0 sm:grid-cols-4">{saved.map((x, n) => <li key={x.id} className="relative m-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={x.src} alt={`Sent photo ${n + 1}`} className="block aspect-square w-full rounded-xl object-cover" />
                <button type="button" aria-label={`Remove sent photo ${n + 1}`} onClick={() => void takeBack(x)} className="absolute right-1 top-1 flex size-11 items-center justify-center"><span className="flex size-8 items-center justify-center rounded-full bg-black/70 text-white"><X className="size-4" aria-hidden /></span></button>
              </li>)}</ul> : null}
              {photos.length ? <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3">{photos.map((x, n) => <li key={x.key} className="relative m-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={x.preview} alt={`Photo ${n + 1} to send`} className="block aspect-square w-full rounded-xl object-cover" />
                <button type="button" aria-label={`Remove photo ${n + 1}`} onClick={() => remove(x)} className="absolute right-1 top-1 flex size-11 items-center justify-center"><span className="flex size-8 items-center justify-center rounded-full bg-black/70 text-white"><X className="size-4" aria-hidden /></span></button>
              </li>)}</ul> : null}
              <input id={p.id} aria-describedby={p["aria-describedby"]} ref={picker} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; if (files.length) void add(files); }} />
              {room > 0 ? <button type="button" disabled={opening} onClick={() => picker.current?.click()} className="flex min-h-24 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#8f8f89] bg-transparent px-4 text-base font-medium text-foreground hover:bg-muted"><ImagePlus className="size-5" aria-hidden />{opening ? "Opening your photos…" : photos.length ? "Add more photos" : "Add photos"}</button> : null}
              {photoError ? <FormAlert>{photoError}</FormAlert> : null}
            </div>}</Field>
            {photos.length ? <Choices label="May we share these photos?" required name="permission" multiple description="We may use them on our website and social media." options={[{ value: "yes", label: "Yes, everyone pictured has given permission", hint: "This includes a parent or guardian for anyone under 18." }]} /> : null}
            <Field label="What is one thing you would change?" note="optional" description="We read every answer when we plan the next event.">{(p) => <textarea {...p} name="feedback" style={{ height: 112, padding: "10px 12px", resize: "vertical" }} maxLength={MAX_FEEDBACK} defaultValue={sent.feedback} />}</Field>
          </FormSection>
          {error ? <FormAlert>{error}</FormAlert> : null}
          <SubmitArea label="Send" busyLabel={busy || "Sending…"} busy={!!busy} />
        </fieldset>
      </form>
    </FormPage>
  );
}
