"use client";
import { startTransition, useActionState, useState, useTransition } from "react";
import { Button, FUNDRAISER_COLORS, Input, Notice, Textarea } from "@omelora/sunrise";
import { GOAL_CENTS } from "@/lib/clubs/commit";
import { BUTTON_MAX, buttonFor, dollars, pageTitle, parseDollars, type Draft } from "@/lib/clubs/domain";
import { save, saveCover } from "../../actions";

type Line = { key: number; name: string; description: string; price: string; quantity: string };
const price = (cents: number) => (cents ? (cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100)) : "");
const COLOR_NAMES: Record<string, string> = { blue: "Blue", green: "Green", plum: "Plum", clay: "Clay", ink: "Black" };

export function Editor({ team, teamName, id, draft, accent, cover, fallback, min, max }: { team: string; teamName: string; id: string; draft: Draft; accent: string; cover: string | null; fallback: string | null; min: string; max?: string }) {
  const [state, run, busy] = useActionState(save.bind(null, team, id), null);
  const [lines, setLines] = useState<Line[]>(() => draft.items.map((i, key) => ({ key, name: i.name, description: i.description ?? "", price: price(i.priceCents), quantity: i.quantity ? String(i.quantity) : "" })));
  const [title, setTitle] = useState(draft.title);
  const change = (key: number, patch: Partial<Line>) => setLines((all) => all.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const event = draft.kind === "ticketed", product = draft.kind === "product";

  return (
    <div className="flex flex-col gap-10">
      <Cover team={team} id={id} current={cover} fallback={fallback} />
      {/* onSubmit instead of action, so React doesn't clear what was typed when something needs fixing. */}
      <form className="flex flex-col gap-10" onSubmit={(e) => { e.preventDefault(); const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter); startTransition(() => run(data)); }}>
        <Part title="The basics">
          <Input label="Name" name="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={90} required hint={`Say what kind of fundraiser it is. Buyers will see “${pageTitle(teamName, title || "Bake sale")}”.`} />
          <Textarea label="What is it, and why is your club doing it?" name="description" defaultValue={draft.description} maxLength={3000} rows={6} hint="We wrote a start for you. Change it to sound like your club." />
          {event || product ? <div className="max-w-xs"><Input label="What the button says" name="buttonText" defaultValue={draft.buttonText || buttonFor(draft)} maxLength={BUTTON_MAX} hint={event ? "Like “Get tickets”." : "Like “Order cookies”."} /></div> : null}
          <Input label="Goal" name="goal" inputMode="decimal" defaultValue={price(draft.goalCents)} hint={`We start every club at ${dollars(GOAL_CENTS)}. Change it if another number fits your club better.`} />
        </Part>

        {draft.kind === "donation" ? <Part title="When"><div className="max-w-xs"><Input label="Last day to give" name="eventDate" type="date" min={min} max={max} defaultValue={draft.eventDate} /></div></Part> : null}
        {event ? <Part title="When and where">
          <div className="grid gap-5 sm:grid-cols-3">
            <Input label="Date" name="eventDate" type="date" min={min} max={max} defaultValue={draft.eventDate} />
            <Input label="Starts" name="startTime" type="time" defaultValue={draft.startTime} />
            <Input label="Ends (optional)" name="endTime" type="time" defaultValue={draft.endTime} />
          </div>
          <Input label="Place" name="location" defaultValue={draft.location} maxLength={200} placeholder="Student Union, Room 204" />
        </Part> : null}
        {product ? <Part title="Orders and pickup">
          <div className="grid gap-5 sm:grid-cols-2">
            <Input label="Last day to order" name="orderDeadline" type="date" min={min} max={max} defaultValue={draft.orderDeadline} />
            <Input label="Pickup day" name="eventDate" type="date" min={min} max={max} defaultValue={draft.eventDate} />
          </div>
          <Textarea label="How pickup works" name="pickup" defaultValue={draft.pickup} maxLength={400} rows={2} />
        </Part> : null}

        {event || product ? <Part title={event ? "Tickets" : "What you're selling"} text={event ? "Set how many people fit. Sales stop by themselves when you're full." : "Leave the amount empty if you can make as many as people order."}>
          <input type="hidden" name="items" value={JSON.stringify(lines.map(({ key: _, ...l }) => l))} />
          <ul className="flex flex-col gap-4">
            {lines.map((l, n) => (
              <li key={l.key} className="rounded-2xl bg-muted p-5">
                <div className="grid gap-4 sm:grid-cols-[1fr_110px_110px]">
                  <Input id={`name-${l.key}`} label="Name" value={l.name} maxLength={80} onChange={(e) => change(l.key, { name: e.target.value })} />
                  <Input id={`price-${l.key}`} label="Price ($)" inputMode="decimal" value={l.price} onChange={(e) => change(l.key, { price: e.target.value })} />
                  <Input id={`quantity-${l.key}`} label="How many" inputMode="numeric" value={l.quantity} onChange={(e) => change(l.key, { quantity: e.target.value.replace(/\D/g, "") })} />
                </div>
                <div className="mt-4 flex flex-wrap items-end gap-3">
                  <div className="min-w-0 flex-1 basis-56"><Input id={`description-${l.key}`} label="Details (optional)" value={l.description} maxLength={200} onChange={(e) => change(l.key, { description: e.target.value })} /></div>
                  <Button variant="ghost" aria-label={`Remove ${l.name || `item ${n + 1}`}`} onClick={() => setLines((all) => all.filter((x) => x.key !== l.key))}>Remove</Button>
                </div>
              </li>
            ))}
          </ul>
          <PriceNote lines={lines} event={event} />
          <div><Button variant="secondary" disabled={lines.length >= 20} onClick={() => setLines((all) => [...all, { key: Math.max(-1, ...all.map((l) => l.key)) + 1, name: "", description: "", price: "", quantity: "" }])}>{event ? "Add a ticket" : "Add a product"}</Button></div>
          <Textarea label="If plans change" name="cancellation" defaultValue={draft.cancellation} maxLength={600} rows={2} hint="Buyers see this before they pay." />
        </Part> : null}

        <Part title="Who can people ask?">
          <div className="grid gap-5 sm:grid-cols-2">
            <Input label="Name" id="contactName" name="contactName" defaultValue={draft.contactName} maxLength={120} />
            <Input label="Email" name="contactEmail" type="email" defaultValue={draft.contactEmail} maxLength={200} hint="Only for us. Your page says to write to Omelora, and we pass questions on to you." />
          </div>
        </Part>
        <Part title="Pick a color">
          <div className="flex flex-wrap gap-3">{Object.entries(FUNDRAISER_COLORS).map(([name, hex]) => (
            <label key={name} className="sr-choice"><input type="radio" name="accent" value={name} defaultChecked={accent === name} /><span aria-hidden="true" className="h-5 w-5 rounded-full" style={{ background: hex }} />{COLOR_NAMES[name]}</label>
          ))}</div>
        </Part>
        {state?.error ? <Notice tone="error">{state.error}</Notice> : state?.ok ? <Notice tone="success">{state.ok}</Notice> : null}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" size="lg" name="then" value="preview" disabled={busy}>{busy ? "Saving…" : "Save and continue"}</Button>
          <Button type="submit" size="lg" variant="outline" disabled={busy}>Save draft</Button>
        </div>
      </form>
    </div>
  );
}

/** Do these prices get the club to the goal? Changes as they type. */
function PriceNote({ lines, event }: { lines: Line[]; event: boolean }) {
  const goal = dollars(GOAL_CENTS), priced = lines.map((l) => ({ cents: parseDollars(l.price) ?? 0, many: Number(l.quantity) || 0 })).filter((l) => l.cents);
  const open = priced.filter((l) => !l.many), total = priced.reduce((n, l) => n + l.cents * l.many, 0), low = open.length ? Math.min(...open.map((l) => l.cents)) : 0;
  const short = !!priced.length && !low && total < GOAL_CENTS;
  return <Notice tone={short ? "warning" : undefined}><p aria-live="polite">{!priced.length ? `Set prices so your club raises about ${goal} after costs.`
    : low ? `At ${dollars(low)} each, you'd sell about ${Math.ceil(GOAL_CENTS / low)} to raise ${goal}. If you have costs, charge a little more so you still get there.`
    : short ? `If everything sells, that's ${dollars(total)}. Charge more or add more ${event ? "tickets" : "to sell"} so you raise about ${goal}.`
    : `If everything sells, that's ${dollars(total)}. Fees and costs come out of it, so check that about ${goal} is left. If not, raise the price a little.`}</p></Notice>;
}

function Part({ title, text, children }: { title: string; text?: string; children: React.ReactNode }) {
  return <section className="flex flex-col gap-5"><div><h2 className="text-xl font-semibold tracking-tight">{title}</h2>{text ? <p className="mt-1 text-base text-muted-foreground">{text}</p> : null}</div>{children}</section>;
}

/** Make the photo small enough to load fast. Also drops the location phones save inside photos. */
async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(image.width * scale), height: Math.round(image.height * scale) });
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  for (const quality of [0.82, 0.7, 0.55, 0.4]) {
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
    if (blob && blob.size < 800_000) return blob;
  }
  throw new Error("too big");
}

function Cover({ team, id, current, fallback }: { team: string; id: string; current: string | null; fallback: string | null }) {
  const [shown, setShown] = useState(current);
  const [error, setError] = useState("");
  const [busy, run] = useTransition();
  const pick = (file?: File) => file && run(async () => {
    setError("");
    try {
      const small = await shrink(file);
      const form = new FormData(); form.set("cover", new File([small], "cover.jpg", { type: "image/jpeg" }));
      const result = await saveCover(team, id, form);
      if (result?.error) setError(result.error); else setShown(URL.createObjectURL(small));
    } catch { setError("We couldn't use that file. Try a JPEG or PNG."); }
  });
  const src = shown ?? fallback;
  return (
    <section className="flex flex-col gap-4">
      {src ? <img src={src} alt={shown ? "Your cover photo" : "The project's photo"} className="aspect-[16/9] w-full rounded-3xl bg-muted object-cover" /> : <div className="aspect-[16/9] w-full rounded-3xl bg-muted" />}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="sr-button sr-button--secondary focus-within:ring-2 focus-within:ring-ring">{busy ? "Uploading…" : shown ? "Change photo" : "Add your club's photo"}<input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} /></label>
        <p className="text-base text-muted-foreground">{shown ? "Only use photos you took, with the OK of everyone in them. If someone is under 18, ask their parent or guardian too." : "We'll use the project's photo until you add one."}</p>
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
    </section>
  );
}
