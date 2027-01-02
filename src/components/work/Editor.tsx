"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Checkbox, Input, Notice, Select, Textarea } from "@omelora/sunrise";
import { choices, ids, newItem, normalize, present, problemsIn, rows, str, titleOf, visibleFields, visibleSections, type Data, type Field, type Problem } from "@/lib/opportunities/schema";
import { workflow } from "@/lib/opportunities/workflows";
import { FileLink, WorkView, type Files } from "./WorkView";

const ACCEPT = { pdf: "application/pdf", image: "image/png,image/jpeg", proof: "application/pdf,image/png,image/jpeg" }, MAX = 4 * 1024 * 1024;
type Save = "saved" | "waiting" | "saving" | "offline" | "stale";
const SAVE_TEXT: Record<Save, string> = { saved: "All changes saved", waiting: "Saving…", saving: "Saving…", offline: "Not saved yet. We'll keep trying, and your answers are safe on this device.", stale: "This draft is newer somewhere else" };

type Ctx = { id: string; files: Files; problems: Map<string, string>; set: (path: string, value: unknown) => void; addFile: (id: string, file: Files[string]) => void; onUpload: (busy: boolean) => void };

/** Writes one assignment. Saves as they type, and keeps a copy on the device in case the connection drops. */
export function Editor({ id, workflowId, back, initial, saves, files: start, canDelete, again }: { id: string; workflowId: string; back: string; initial: Data; saves: number; files: Files; canDelete: boolean; again: boolean }) {
  const w = workflow(workflowId)!, router = useRouter(), key = `work:${id}`;
  const [data, setData] = useState<Data>(initial), [files, setFiles] = useState(start), [state, setState] = useState<Save>("saved"), [view, setView] = useState<"edit" | "preview">("edit");
  const [problems, setProblems] = useState<Problem[]>([]), [error, setError] = useState(""), [busy, setBusy] = useState(false), [uploads, setUploads] = useState(0), [restored, setRestored] = useState(false);
  const now = useRef(data), count = useRef(saves), timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined), running = useRef<Promise<boolean> | null>(null), dirty = useRef(false), closed = useRef(false), top = useRef<HTMLDivElement>(null), retry = useRef<() => Promise<boolean>>(async () => false);

  /** One save at a time. Anything typed meanwhile goes in the next one. */
  const save = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current); timer.current = undefined;
    while (running.current) await running.current;
    if (closed.current) return false;
    if (!dirty.current) return true;
    dirty.current = false; setState("saving");
    const run = (async () => {
      try {
        const r = await fetch(`/api/work/${id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data: now.current, saves: count.current }) }), b = await r.json();
        if (r.ok) { count.current = b.saves; if (!dirty.current) { try { localStorage.removeItem(key); } catch { /* Storage is off. */ } setState("saved"); } return true; }
        if (r.status === 412 || r.status === 409) { closed.current = true; setState("stale"); setError(b.error); return false; }
        throw new Error(b.error);
      } catch {
        dirty.current = true; setState("offline"); timer.current = setTimeout(() => void retry.current(), 8000);
        return false;
      }
    })();
    running.current = run;
    const ok = await run;
    running.current = null;
    return ok;
  }, [id, key]);

  useEffect(() => { retry.current = save; }, [save]);

  const change = useCallback((next: Data) => {
    now.current = next; setData(next);
    if (closed.current) return;
    dirty.current = true; setState("waiting");
    try { localStorage.setItem(key, JSON.stringify({ saves: count.current, data: next })); } catch { /* Full, or off. */ }
    clearTimeout(timer.current); timer.current = setTimeout(() => void save(), 1200);
  }, [key, save]);

  // Answers that never reached us, because the connection dropped or the tab closed.
  useEffect(() => {
    const soon = setTimeout(() => {
      try {
        const kept = JSON.parse(localStorage.getItem(key) ?? "null") as { saves: number; data: unknown } | null;
        if (kept && kept.saves === count.current && JSON.stringify(normalize(w, kept.data)) !== JSON.stringify(normalize(w, now.current))) { change(normalize(w, kept.data)); setRestored(true); }
        else if (kept) localStorage.removeItem(key);
      } catch { /* Nothing to bring back. */ }
    });
    return () => clearTimeout(soon);
  }, [key, w, change]);
  useEffect(() => {
    const leave = () => { if (document.visibilityState === "hidden" && dirty.current) void save(); }, warn = (e: BeforeUnloadEvent) => { if (dirty.current && !closed.current) e.preventDefault(); };
    document.addEventListener("visibilitychange", leave); window.addEventListener("beforeunload", warn);
    return () => { document.removeEventListener("visibilitychange", leave); window.removeEventListener("beforeunload", warn); if (dirty.current) void save(); };
  }, [save]);

  const set = (path: string, value: unknown) => {
    change(put(now.current, path.split("."), value));
    setProblems((list) => list.filter((p) => p.path !== path && !p.path.startsWith(`${path}.`)));
  };
  const show = (list: Problem[]) => {
    setProblems(list); setView("edit");
    requestAnimationFrame(() => { const el = list[0] && document.getElementById(`f-${list[0].path}`); (el ?? top.current)?.scrollIntoView({ block: "center" }); el?.focus({ preventScroll: true }); });
  };
  const submit = async () => {
    if (busy || closed.current) return;
    setError("");
    const found = problemsIn(w, normalize(w, now.current));
    if (found.length) { setError(found.length === 1 ? "One answer still needs your attention." : `${found.length} answers still need your attention.`); return show(found); }
    setBusy(true);
    if (!(await save())) { setBusy(false); if (!closed.current) setError("We couldn't save your latest changes. Please check your connection and try again."); return; }
    try {
      const r = await fetch(`/api/work/${id}/submit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ data: now.current, saves: count.current }) }), b = await r.json();
      if (!r.ok) { setBusy(false); setError(b.error); if (b.problems?.length) show(b.problems); return; }
      closed.current = true; dirty.current = false;
      try { localStorage.removeItem(key); } catch { /* Storage is off. */ }
      router.replace(`${back}/work/${id}?sent=${b.late ? "late" : "1"}`); router.refresh(); window.scrollTo(0, 0);
    } catch { setBusy(false); setError("We couldn't reach Bridge. Your answers are saved, so please check your connection and try again."); }
  };
  const remove = async () => {
    if (!window.confirm("Delete this draft? This can't be undone.")) return;
    setBusy(true); await running.current;
    const r = await fetch(`/api/work/${id}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) { setBusy(false); setError((await r?.json().catch(() => null))?.error ?? "We couldn't delete this draft. Please try again."); return; }
    closed.current = true; dirty.current = false;
    try { localStorage.removeItem(key); } catch { /* Storage is off. */ }
    router.push(back); router.refresh();
  };

  const ctx: Ctx = { id, files, problems: new Map(problems.map((p) => [p.path, p.message])), set, addFile: (fid, f) => setFiles((all) => ({ ...all, [fid]: f })), onUpload: (on) => setUploads((n) => n + (on ? 1 : -1)) };
  const resource = w.kind === "resource", hours = w.hours.from === "minutes" && Number(data[w.hours.key]) > 0 ? Math.round((Number(data[w.hours.key]) / 60) * 100) / 100 : 0;
  return (
    <div ref={top} className="flex scroll-mt-6 flex-col gap-8">
      <div className="sticky top-0 z-10 -mx-1 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-background px-1 py-3">
        <p role="status" className={`text-sm ${state === "offline" || state === "stale" ? "font-medium text-[#8f1d1d]" : "text-muted-foreground"}`}>{SAVE_TEXT[state]}</p>
        <div className="flex gap-2">
          {resource ? <Button size="sm" variant="outline" onClick={() => { setView(view === "edit" ? "preview" : "edit"); top.current?.scrollIntoView(); }}>{view === "edit" ? "Preview" : "Keep editing"}</Button> : null}
          <Button size="sm" variant="ghost" onClick={async () => { if (closed.current || (await save()) || window.confirm("Your latest changes haven't reached Bridge yet. They're saved on this device. Leave anyway?")) router.push(back); }}>Save and close</Button>
        </div>
      </div>
      {restored ? <Notice>We brought back the changes you made last time.</Notice> : null}
      {state === "stale" ? <Notice tone="error"><span>{error}</span> <button type="button" className="font-medium text-link underline underline-offset-2" onClick={() => { try { localStorage.removeItem(key); } catch { /* Storage is off. */ } window.location.reload(); }}>Reload the page</button></Notice> : null}

      {view === "preview" ? <>
        <h2 className="text-2xl font-semibold tracking-tight">{titleOf(w, data)}</h2>
        <WorkView sections={present(w, normalize(w, data), ["student", "teacher"])} files={files} />
        {state === "saved" ? <a className="self-start text-base font-medium text-link underline underline-offset-2" href={`/api/work/${id}/pdf?for=student`} target="_blank" rel="noopener noreferrer">Open as PDF</a> : null}
      </> : <form noValidate className="flex flex-col gap-12" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        {visibleSections(w, data).map((s) => (
          <section key={s.id} className="flex flex-col gap-5">
            <div><h2 className="text-xl font-semibold tracking-tight">{s.title}</h2>{s.intro ? <p className="mt-1.5 text-base leading-relaxed text-muted-foreground">{s.intro}</p> : null}</div>
            <Questions fields={s.fields} data={data} at="" ctx={ctx} />
            {s.id === "period" && hours ? <p className="text-base">That&apos;s <strong className="font-semibold">{hours} {hours === 1 ? "hour" : "hours"}</strong> of service.</p> : null}
          </section>
        ))}
        {error && state !== "stale" ? <Notice tone="error">{error}</Notice> : null}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="lg" disabled={busy || uploads > 0 || state === "stale"}>{busy ? "Submitting…" : uploads ? "Waiting for your file…" : again ? "Submit again" : "Submit"}</Button>
          {canDelete ? <Button type="button" size="lg" variant="ghost" disabled={busy} onClick={remove}>Delete draft</Button> : null}
        </div>
      </form>}
    </div>
  );
}

/** Change one answer without touching the rest. */
function put(data: Data, [head, ...rest]: string[], value: unknown): Data {
  if (!rest.length) return { ...data, [head]: value };
  const [index, ...deeper] = rest, list = rows(data[head]);
  return { ...data, [head]: list.map((row, i) => (i === Number(index) ? put(row, deeper, value) : row)) };
}

function Questions({ fields, data, at, ctx }: { fields: readonly Field[]; data: Data; at: string; ctx: Ctx }) {
  return <>{visibleFields(fields, data).map((f) => <Question key={f.key} f={f} value={data[f.key]} path={at + f.key} ctx={ctx} />)}</>;
}

function Question({ f, value, path, ctx }: { f: Field; value: unknown; path: string; ctx: Ctx }) {
  const wrong = ctx.problems.get(path), label = f.required || f.type === "check" ? f.label : `${f.label} (optional)`, id = `f-${path}`;
  const shared = { id, name: path, label, error: !!wrong, hint: wrong ? <>{wrong}{f.help ? <span className="mt-0.5 block text-muted-foreground">{f.help}</span> : null}</> : f.help, "aria-required": f.required || undefined };
  switch (f.type) {
    case "long": return <Textarea {...shared} dir="auto" rows={(f.max ?? 2000) > 2500 ? 7 : 3} maxLength={f.max} placeholder={f.placeholder} value={str(value)} onChange={(e) => ctx.set(path, e.target.value)} className="[field-sizing:content]" />;
    case "select": return <Select {...shared} value={str(value)} onChange={(e) => ctx.set(path, e.target.value)}><option value="">Select an option</option>{choices(f).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>;
    case "check": return <div><Checkbox id={id} checked={value === true} aria-invalid={wrong ? true : undefined} aria-describedby={wrong ? `${id}-hint` : undefined} onChange={(e) => ctx.set(path, e.target.checked)}>{f.label}</Checkbox>{wrong ? <p id={`${id}-hint`} className="sr-input-hint is-error">{wrong}</p> : null}</div>;
    case "files": return <Upload f={f} value={ids(value)} path={path} label={label} wrong={wrong} ctx={ctx} />;
    case "list": return <List f={f} value={rows(value)} path={path} wrong={wrong} ctx={ctx} />;
    default: return <Input {...shared} dir={f.type === "text" ? "auto" : undefined} type={f.type === "number" ? "number" : f.type === "date" ? "date" : f.type === "url" ? "url" : "text"} inputMode={f.type === "number" ? "decimal" : undefined} step={f.key === "hoursSpent" ? 0.25 : undefined} min={f.type === "number" ? f.min : undefined} max={f.type === "number" ? f.max : undefined} maxLength={f.type === "text" ? f.max ?? 400 : undefined} placeholder={f.placeholder}
      value={typeof value === "number" ? value : str(value)} onChange={(e) => ctx.set(path, e.target.value)} className={f.type === "number" || f.type === "date" ? "sm:max-w-60" : undefined} />;
  }
}

function List({ f, value, path, wrong, ctx }: { f: Field; value: Data[]; path: string; wrong?: string; ctx: Ctx }) {
  const item = f.item ?? "Entry", fixed = f.least !== undefined && f.least === f.most, move = (from: number, to: number) => { const next = [...value]; next.splice(to, 0, ...next.splice(from, 1)); ctx.set(path, next); };
  const small = (f.of?.length ?? 0) === 1 && f.of![0].type === "text";
  return (
    <fieldset id={`f-${path}`} tabIndex={-1} className="flex min-w-0 flex-col gap-4 outline-none">
      <legend className="sr-input-label mb-2">{f.label}{f.required ? "" : " (optional)"}</legend>
      {f.help ? <p className="sr-input-hint -mt-2">{f.help}</p> : null}
      {value.map((row, i) => small ? (
        <div key={i} className="flex items-end gap-2"><div className="min-w-0 flex-1"><Question f={{ ...f.of![0], label: `${item} ${i + 1}` }} value={row[f.of![0].key]} path={`${path}.${i}.${f.of![0].key}`} ctx={ctx} /></div><Button type="button" variant="ghost" size="sm" className="mb-1" aria-label={`Remove ${item.toLowerCase()} ${i + 1}`} onClick={() => ctx.set(path, value.filter((_, n) => n !== i))}>Remove</Button></div>
      ) : (
        <div key={i} role="group" aria-label={`${item} ${i + 1}`} className="flex min-w-0 flex-col gap-4 rounded-2xl border border-border p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2"><h3 className="text-base font-semibold">{item} {i + 1}</h3>
            {fixed ? null : <div className="flex gap-1">
              {i > 0 ? <Button type="button" variant="ghost" size="sm" aria-label={`Move ${item.toLowerCase()} ${i + 1} up`} onClick={() => move(i, i - 1)}>Move up</Button> : null}
              <Button type="button" variant="ghost" size="sm" aria-label={`Remove ${item.toLowerCase()} ${i + 1}`} onClick={() => { if (!Object.values(row).some((v) => (Array.isArray(v) ? v.length : v)) || window.confirm(`Remove ${item.toLowerCase()} ${i + 1}?`)) ctx.set(path, value.filter((_, n) => n !== i)); }}>Remove</Button>
            </div>}</div>
          <Questions fields={f.of ?? []} data={row} at={`${path}.${i}.`} ctx={ctx} />
        </div>
      ))}
      {wrong ? <p className="sr-input-hint is-error">{wrong}</p> : null}
      {value.length < (f.most ?? 60) ? <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => ctx.set(path, [...value, newItem(f)])}>Add {/^[aeiou]/i.test(item) ? "an" : "a"} {item.toLowerCase()}</Button> : null}
    </fieldset>
  );
}

function Upload({ f, value, path, label, wrong, ctx }: { f: Field; value: string[]; path: string; label: string; wrong?: string; ctx: Ctx }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), accept = f.accept ?? "proof", most = f.most ?? 1, id = `f-${path}`, bad = error || wrong;
  const add = async (file: File) => {
    setBusy(true); setError(""); ctx.onUpload(true);
    try {
      const ready = file.type.startsWith("image/") ? await shrink(file) : file;
      if (ready.size > MAX) throw new Error("That file is over 4 MB. Please make it smaller and try again.");
      const form = new FormData(); form.set("path", path); form.set("file", ready);
      const r = await fetch(`/api/work/${ctx.id}/files`, { method: "POST", body: form }), b = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(b.error || "We couldn't upload that file. Please try again.");
      ctx.addFile(b.id, { name: b.name, type: b.type, href: `/api/work/${ctx.id}/files/${b.id}` });
      ctx.set(path, [...new Set([...value, b.id])].slice(-most));
    } catch (e) { setError(e instanceof TypeError ? "We couldn't upload that file. Please check your connection and try again." : e instanceof Error ? e.message : "We couldn't upload that file. Please try again."); }
    setBusy(false); ctx.onUpload(false);
  };
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <label htmlFor={id} className="sr-input-label">{label}</label>
      {value.map((v) => <div key={v} className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-border p-3"><FileLink file={ctx.files[v]} /><Button type="button" size="sm" variant="ghost" aria-label={`Remove ${ctx.files[v]?.name ?? "file"}`} onClick={() => ctx.set(path, value.filter((x) => x !== v))}>Remove</Button></div>)}
      {value.length < most ? <input id={id} type="file" accept={ACCEPT[accept]} disabled={busy} aria-invalid={bad ? true : undefined} aria-describedby={`${id}-hint`} className="block w-full min-w-0 text-base text-muted-foreground file:mr-4 file:cursor-pointer file:rounded-full file:border file:border-solid file:border-border file:bg-background file:px-4 file:py-2 file:text-base file:font-medium file:text-foreground hover:file:bg-muted" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void add(file); }} /> : null}
      <p id={`${id}-hint`} role={bad ? "alert" : undefined} className={`sr-input-hint ${bad ? "is-error" : ""}`}>{busy ? "Uploading…" : bad || f.help || (accept === "image" ? "PNG or JPEG, up to 4 MB." : accept === "pdf" ? "PDF, up to 4 MB." : "PDF, PNG or JPEG, up to 4 MB.")}</p>
    </div>
  );
}

/** Phone photos are far larger than a page needs. Shrinking them here also removes their location. */
async function shrink(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file), scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas"); canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
    const draw = canvas.getContext("2d")!; draw.fillStyle = "#fff"; draw.fillRect(0, 0, canvas.width, canvas.height); draw.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.88));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch { return file; }
}
