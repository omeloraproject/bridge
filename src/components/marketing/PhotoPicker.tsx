"use client";
import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { Button, Checkbox, EmptyState, Input, Notice, Select, cn } from "@omelora/sunrise";
import { permissionProblem, type Asset, type Permission } from "@/lib/marketing/domain";
import { Dialog } from "./Dialog";
import { api, assetUrl, message, prepare, type Ready } from "./client";

type Details = { name: string; source: string; showsMinors: boolean; permission: Permission; permissionNote: string };

/** Where a photo came from and whether we may use it. Asked once, when it's uploaded. */
function PhotoDetails({ value, onChange, background }: { value: Details; onChange: (d: Details) => void; background: boolean }) {
  const set = (o: Partial<Details>) => onChange({ ...value, ...o });
  return (
    <div className="flex flex-col gap-5">
      <Input id="asset-name" label="Name" value={value.name} maxLength={120} onChange={(e) => set({ name: e.target.value })} />
      <Input id="asset-source" label={background ? "Who made it?" : "Who took it or sent it to us?"} value={value.source} maxLength={200} onChange={(e) => set({ source: e.target.value })} />
      {background ? null : <Checkbox checked={value.showsMinors} onChange={(e) => set({ showsMinors: e.target.checked })}>It shows someone under 18</Checkbox>}
      <Select id="asset-permission" label="Can we post it?" value={value.permission} onChange={(e) => set({ permission: e.target.value as Permission })} hint={value.permission === "asking" ? "You can use it in drafts. It can't be approved until you have a yes." : undefined}>
        <option value="asking">Still checking</option><option value="yes">Yes, we have permission</option><option value="no">No</option>
      </Select>
      {value.permission === "yes" && value.showsMinors ? <Input id="asset-note" label="Who gave permission, and when?" value={value.permissionNote} maxLength={300} hint="A parent, a guardian, or the school or center." onChange={(e) => set({ permissionNote: e.target.value })} /> : null}
    </div>
  );
}

export function PhotoPicker({ kind = "photo", assets, onAssets, onPick, onClose }: { kind?: Asset["kind"]; assets: Asset[]; onAssets: (a: Asset[]) => void; onPick: (a: Asset) => void; onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null), background = kind === "background", shown = assets.filter((a) => a.kind === kind);
  const [ready, setReady] = useState<Ready | null>(null), [editing, setEditing] = useState<Asset | null>(null), [details, setDetails] = useState<Details | null>(null), [busy, setBusy] = useState(""), [error, setError] = useState(""), [over, setOver] = useState(false);
  const run = async (what: string, work: () => Promise<void>) => { setBusy(what); setError(""); try { await work(); } catch (e) { setError(message(e)); } finally { setBusy(""); } };
  const take = (file?: File) => file && run("open", async () => { setReady(await prepare(file)); setDetails({ name: file.name.replace(/\.\w+$/, "").slice(0, 80), source: "", showsMinors: false, permission: "asking", permissionNote: "" }); });
  const upload = () => run("save", async () => {
    const form = new FormData(); form.set("file", ready!.file); form.set("thumb", ready!.thumb); form.set("kind", kind);
    for (const [k, v] of Object.entries({ ...details!, width: ready!.width, height: ready!.height, cutout: ready!.cutout, tone: ready!.tone })) form.set(k, String(v));
    const asset = await api<Asset>("assets", "POST", form); URL.revokeObjectURL(ready!.url); onAssets([asset, ...assets]); onPick(asset);
  });
  const save = () => run("save", async () => { const { asset } = await api<{ asset: Asset }>(`assets/${editing!.id}`, "PATCH", details); onAssets(assets.map((a) => (a.id === asset.id ? asset : a))); setEditing(null); setDetails(null); });
  const remove = () => { if (window.confirm(`Delete "${editing!.name}" for good? You can't undo this.`)) void run("delete", async () => { await api(`assets/${editing!.id}`, "DELETE"); onAssets(assets.filter((a) => a.id !== editing!.id)); setEditing(null); setDetails(null); }); };
  const title = editing ? "Photo details" : ready ? (background ? "Add a background" : "Add a photo") : background ? "Your backgrounds" : "Photos";
  return (
    <Dialog title={title} onClose={onClose} wide={!details}>
      {error ? <div className="mb-5"><Notice tone="error">{error}</Notice></div> : null}
      {details ? (
        <div className="flex flex-col gap-6">
          {/* eslint-disable-next-line @next/next/no-img-element -- private or not uploaded yet */}
          <img src={ready?.url ?? assetUrl(editing!.id, true)} alt="" className="max-h-64 w-fit max-w-full self-center rounded-xl bg-muted object-contain" />
          <PhotoDetails value={details} onChange={setDetails} background={background} />
          <div className="flex flex-wrap gap-3">
            <Button disabled={!!busy} onClick={ready ? upload : save}>{busy === "save" ? "Saving…" : ready ? "Save and use it" : "Save"}</Button>
            <Button variant="ghost" disabled={!!busy} onClick={() => { setReady(null); setEditing(null); setDetails(null); setError(""); }}>Back</Button>
            {editing ? <Button variant="ghost" className="ml-auto text-destructive" disabled={!!busy} onClick={remove}>{busy === "delete" ? "Deleting…" : "Delete"}</Button> : null}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <button type="button" disabled={!!busy} onClick={() => input.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files[0]); }}
            className={cn("flex items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-input px-5 py-8 text-base font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", over && "border-primary bg-primary-soft")}>
            <Upload className="h-5 w-5" aria-hidden="true" />{busy ? "Opening…" : "Upload a picture"}
          </button>
          <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-label="Upload a picture" onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ""; }} />
          {shown.length ? (
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
              {shown.map((a) => { const problem = permissionProblem(a); return (
                <li key={a.id} className="min-w-0">
                  <button type="button" onClick={() => onPick(a)} className="block w-full overflow-hidden rounded-xl bg-muted transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                    {/* eslint-disable-next-line @next/next/no-img-element -- private, so it can't go through the image optimizer */}
                    <img src={assetUrl(a.id, true)} alt={`Use ${a.name}`} loading="lazy" className={cn("aspect-square w-full", a.cutout ? "object-contain" : "object-cover")} />
                  </button>
                  <p className="mt-2 truncate text-sm font-medium">{a.name}</p>
                  <button type="button" className="text-left text-sm text-link" onClick={() => { setEditing(a); setDetails({ name: a.name, source: a.source, showsMinors: a.showsMinors, permission: a.permission, permissionNote: a.permissionNote }); }}>{a.permission === "no" ? "Can't be posted" : problem ? "Check permission" : "Details"}</button>
                </li>
              ); })}
            </ul>
          ) : <EmptyState title={background ? "No backgrounds yet" : "No photos yet"} description={background ? "Upload one to use it behind your words." : "Upload real photos from our work. They stay private to the marketing team."} />}
        </div>
      )}
    </Dialog>
  );
}
