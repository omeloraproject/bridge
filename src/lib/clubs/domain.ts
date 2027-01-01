/** Rules with no database, network or framework, so tests can run them directly. Money is whole cents. */

export const KINDS = ["ticketed", "product", "donation"] as const;
export type Kind = (typeof KINDS)[number];
export const KIND_LABEL: Record<Kind, string> = { ticketed: "Ticketed event", product: "Preorder sale", donation: "Donation campaign" };

export const STATUSES = ["draft", "in_review", "changes_requested", "approved", "published", "ended", "cancelled"] as const;
export type Status = (typeof STATUSES)[number];
export const COST_LABEL: Record<string, string> = { requested: "Under review", approved: "Approved", paid: "Paid", declined: "Not approved" };
export const STATUS_LABEL: Record<Status, string> = {
  draft: "Draft", in_review: "In review", changes_requested: "Changes needed", approved: "Approved",
  published: "Live", ended: "Finished", cancelled: "Cancelled",
};

const MOVES: Record<Status, { to: Status; by: "leader" | "staff" }[]> = {
  draft: [{ to: "in_review", by: "leader" }, { to: "cancelled", by: "leader" }],
  in_review: [{ to: "draft", by: "leader" }, { to: "approved", by: "staff" }, { to: "changes_requested", by: "staff" }, { to: "cancelled", by: "leader" }],
  changes_requested: [{ to: "in_review", by: "leader" }, { to: "cancelled", by: "leader" }],
  approved: [{ to: "published", by: "leader" }, { to: "changes_requested", by: "staff" }, { to: "cancelled", by: "leader" }],
  published: [{ to: "ended", by: "leader" }, { to: "cancelled", by: "staff" }],
  ended: [],
  cancelled: [],
};
/** Staff can make every move a leader can. */
export const canMove = (from: string, to: Status, by: "leader" | "staff") =>
  (MOVES[from as Status] ?? []).some((m) => m.to === to && (by === "staff" || m.by === "leader"));
/** Leaders change the details only while it's theirs. Once approved, what was approved is what goes live. */
export const isEditable = (status: string) => status === "draft" || status === "changes_requested";

/** "12", "$12.50" or "1,200" in cents, or null if it isn't an amount. */
export function parseDollars(text: string): number | null {
  const clean = text.trim().replace(/^\$/, "").replace(/,(?=\d{3}(\D|$))/g, "");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(clean)) return null;
  const [whole, part = ""] = clean.split(".");
  return Number(whole) * 100 + Number(part.padEnd(2, "0"));
}
export const dollars = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);

export const isDate = (text: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text)) && new Date(text).toISOString().slice(0, 10) === text;
export const isTime = (text: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(text);
/** "2027-02-14" as "Sunday, February 14". */
export const longDate = (date: string) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric" }).format(new Date(date));
export const shortDate = (date: string | Date) => new Intl.DateTimeFormat("en-US", { timeZone: typeof date === "string" ? "UTC" : "America/New_York", month: "short", day: "numeric", year: "numeric" }).format(new Date(date));
/** "18:00" as "6 PM". */
export const clock = (time: string) => { const [h, m] = time.split(":").map(Number); return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`; };
/** "12 PM to 3 PM", or only when it starts. */
export const hours = (e: { startTime: string | null; endTime: string | null }) => (e.startTime ? clock(e.startTime) + (e.endTime ? ` to ${clock(e.endTime)}` : "") : "");
export const isEmail = (text: string) => text.length <= 200 && /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]+$/.test(text);

/** "Riverside Key Club: Cookie Box Preorder". Skips the club's name if they already typed it. */
export function pageTitle(team: string, title: string) {
  const club = team.trim(), rest = title.trim();
  const own = rest.toLowerCase().startsWith(club.toLowerCase()) ? rest.slice(club.length) : null;
  return `${club}: ${own !== null && /^\s*[:,-]/.test(own) ? own.replace(/^[\s:,-]+/, "") : rest}`;
}
/** Givebutter can cut off anything longer. */
export const BUTTON_MAX = 18;
/** What the button says. Fundraise has the same rule for the public page. */
export const buttonFor = (f: { kind: string; buttonText?: string | null }) => f.buttonText?.trim() || (f.kind === "ticketed" ? "Get tickets" : f.kind === "product" ? "Order now" : "Give");

export type Item = { id?: string; name: string; description?: string; priceCents: number; quantity: number | null };
export type Draft = {
  kind: Kind; title: string; description: string; buttonText: string; eventDate: string; startTime: string; endTime: string; location: string;
  pickup: string; orderDeadline: string; contactName: string; contactEmail: string; cancellation: string; goalCents: number; items: Item[];
};
export type Problem = { field: string; message: string };

/** What still has to be filled in before staff can look at it. Drafts can be saved with any of these. */
export function problems(draft: Draft, project: { start?: string; end?: string }, today: string): Problem[] {
  const out: Problem[] = [];
  const need = (field: string, ok: unknown, message: string) => { if (!ok) out.push({ field, message }); };
  need("title", draft.title.trim().length >= 4 && draft.title.length <= 90, "Enter a name between 4 and 90 characters.");
  need("description", draft.description.trim().length >= 40, "Add a sentence or two describing your fundraiser and why it matters to your club.");
  need("buttonText", draft.buttonText.length <= BUTTON_MAX, `Button text must be ${BUTTON_MAX} characters or fewer.`);
  need("contactEmail", isEmail(draft.contactEmail), "Add an email address where we can forward supporters' questions.");
  need("goalCents", draft.goalCents > 0, "Enter a goal.");

  const within = (field: string, date: string, what: string) => {
    if (!date) return;
    if (!isDate(date)) return void out.push({ field, message: `Check the ${what}.` });
    if (date < today) out.push({ field, message: `The ${what} has already passed.` });
    else if ((project.start && date < project.start) || (project.end && date > project.end)) out.push({ field, message: `The ${what} must fall within the project's dates.` });
  };
  if (draft.kind === "ticketed") {
    need("eventDate", draft.eventDate, "Choose a date.");
    need("startTime", isTime(draft.startTime), "Add a start time.");
    need("location", draft.location.trim(), "Add a location.");
  }
  if (draft.kind === "donation") need("eventDate", draft.eventDate, "Choose the last day to donate.");
  if (draft.kind === "product") {
    need("orderDeadline", draft.orderDeadline, "Choose the last day to order.");
    need("pickup", draft.pickup.trim(), "Add details about when and where to pick up orders.");
    if (isDate(draft.orderDeadline) && isDate(draft.eventDate) && draft.orderDeadline > draft.eventDate) out.push({ field: "orderDeadline", message: "The order deadline must be on or before the pickup day." });
  }
  within("eventDate", draft.eventDate, draft.kind === "product" ? "pickup day" : draft.kind === "donation" ? "last day to give" : "event date");
  within("orderDeadline", draft.orderDeadline, "order deadline");
  if (isTime(draft.startTime) && isTime(draft.endTime) && draft.endTime <= draft.startTime) out.push({ field: "endTime", message: "The end time must be after the start time." });

  if (draft.kind !== "donation") {
    need("cancellation", draft.cancellation.trim(), "Explain what happens if the event is cancelled or a guest can't attend.");
    need("items", draft.items.length > 0, draft.kind === "ticketed" ? "Add at least one ticket." : "Add at least one product.");
    const names = new Set<string>();
    for (const item of draft.items) {
      const name = item.name.trim().toLowerCase();
      if (!name) out.push({ field: "items", message: "Every item needs a name." });
      // Payments come back with the item's name, so two the same couldn't be told apart.
      else if (names.has(name)) out.push({ field: "items", message: `Two items are named “${item.name.trim()}”. Please give each one a unique name.` });
      names.add(name);
      if (!(item.priceCents >= 100)) out.push({ field: "items", message: `Set a price of at least $1 for ${item.name.trim() || "each item"}.` });
      if (item.quantity !== null && !(Number.isSafeInteger(item.quantity) && item.quantity > 0)) out.push({ field: "items", message: `Check the quantity for ${item.name.trim() || "each item"}.` });
    }
    if (draft.kind === "ticketed") need("items", draft.items.every((i) => i.quantity !== null), "Enter your capacity so that tickets aren't oversold.");
  }
  return out;
}

export type PaymentRow = { grossCents: number; feeCents: number; refundedCents: number; settledAt: Date | string | null };
export type CostRow = { amountCents: number; status: string };
/** Hack Club, our fiscal sponsor, keeps this share of what reaches our account. */
export const SPONSOR_SHARE = 0.07;
/** Collected is verified online money. Nothing a club types in is ever counted here. */
export function moneyFor(payments: PaymentRow[], costs: CostRow[] = []) {
  const sum = (pick: (p: PaymentRow) => number) => payments.reduce((n, p) => n + pick(p), 0);
  const gross = sum((p) => p.grossCents), refunds = sum((p) => p.refundedCents), fees = sum((p) => p.feeCents);
  const cost = costs.filter((c) => c.status === "approved" || c.status === "paid").reduce((n, c) => n + c.amountCents, 0);
  const collected = gross - refunds;
  // Our estimate: Hack Club takes its share from the account, after the card fee.
  const sponsor = Math.round(Math.max(0, collected - fees) * SPONSOR_SHARE);
  const left = (list: PaymentRow[]) => list.reduce((n, p) => n + p.grossCents - p.refundedCents - p.feeCents, 0);
  // A refund still costs its fee. Until a payout covers it, that comes out of what's on the way, then out of the bank.
  const waiting = left(payments.filter((p) => !p.settledAt)), pending = Math.max(0, waiting);
  return { gross, refunds, collected, fees, sponsor, costs: cost, net: collected - fees - sponsor - cost, settled: Math.max(0, left(payments.filter((p) => p.settledAt)) + Math.min(0, waiting)), pending };
}

type Sold = { grossCents: number; refundedCents: number; lines: { itemId: string | null; quantity: number }[] };
/** Everything a fundraiser costs. For a shared event that includes what the venue charges for each ticket it has sold. */
export const costsOf = (f: { costs: CostRow[]; unitCostCents: number; payments: Sold[] }): CostRow[] => (f.unitCostCents ? [...f.costs, { amountCents: f.unitCostCents * ticketsSold(f.payments), status: "approved" }] : f.costs);
export const ticketsSold = (payments: Sold[]) => [...soldByItem(payments).values()].reduce((n, x) => n + x, 0);

/** How many of each item have sold. A fully refunded payment gives its places back. */
export function soldByItem(payments: Sold[]) {
  const sold = new Map<string, number>();
  for (const p of payments) if (p.refundedCents < p.grossCents) for (const l of p.lines) if (l.itemId) sold.set(l.itemId, (sold.get(l.itemId) ?? 0) + l.quantity);
  return sold;
}

export const slugify = (text: string) => text.toLowerCase().replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70).replace(/-+$/, "");
/** A free public address. Phase 1 pages keep theirs, so `taken` has to include them. */
export function freeSlug(team: string, title: string, taken: Set<string>) {
  const base = slugify(team) || "club", long = slugify(`${team} ${title}`) || base;
  for (const option of [long, ...Array.from({ length: 50 }, (_, i) => `${long}-${i + 2}`)]) if (!taken.has(option)) return option;
  throw new Error("No free address");
}

export type StepKey = "activate" | "event" | "join" | "choose" | "finish" | "review" | "changes" | "advisor" | "school" | "publish" | "share" | "handout" | "thanks" | "close" | "again";
export type StepInput = {
  activated: boolean; inOpenProject: boolean; openProject: boolean; today: string; /** There's a shared event this club can still join. */ event?: boolean;
  fundraisers: { id: string; status: string; eventDate: string | null; orderDeadline: string | null; unfulfilled: number; /** Part of a shared event. We close those. */ shared?: boolean; /** Approved by us, but its advisor or school hasn't said yes. */ needs?: "advisor" | "school" | null }[];
};
/** The one thing a club should do now. */
export function nextStep(input: StepInput): { key: StepKey; fundraiserId?: string } {
  const has = (status: string) => input.fundraisers.find((f) => f.status === status);
  const changes = has("changes_requested"); if (changes) return { key: "changes", fundraiserId: changes.id };
  const ready = input.fundraisers.find((f) => f.status === "approved" && !f.needs); if (ready) return { key: "publish", fundraiserId: ready.id };
  for (const f of input.fundraisers) if (f.status === "published") {
    const last = [f.eventDate, f.orderDeadline].filter(Boolean).sort().pop();
    if (last && last < input.today) return f.shared ? { key: "thanks", fundraiserId: f.id } : f.unfulfilled ? { key: "handout", fundraiserId: f.id } : { key: "close", fundraiserId: f.id };
    return { key: "share", fundraiserId: f.id };
  }
  const held = has("approved"); if (held) return { key: held.needs === "school" ? "school" : "advisor", fundraiserId: held.id };
  // Joining a shared event takes everything it needs, so there's no setup before it.
  if (!input.activated) return { key: input.event ? "event" : "activate" };
  const draft = has("draft"); if (draft) return { key: "finish", fundraiserId: draft.id };
  const waiting = has("in_review"); if (waiting) return { key: "review", fundraiserId: waiting.id };
  if (input.event) return { key: "event" };
  if (input.openProject && !input.inOpenProject) return { key: "join" };
  return { key: input.fundraisers.some((f) => f.status === "ended") ? "again" : "choose" };
}

/** "Build a computer lab" reads as "helps build a computer lab". Anything that isn't an action reads as "supports …". */
export function causePhrase(name: string) {
  const lower = name.charAt(0).toLowerCase() + name.slice(1);
  return /^(build|send|give|support|fund|equip|provide|help|bring|deliver|stock|repair|buy|donate|create|open|feed|teach|plant|make)\b/.test(lower) ? `helps ${lower}` : `supports ${name}`;
}
export const median = (values: number[]) => { const s = [...values].sort((a, b) => a - b), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : null; };

/**
 * Which project a new fundraiser is for. Starting one joins its project, so use the one they asked for or the open one they're in
 * (newest first). Null means they have to pick, because we never choose between projects for them.
 */
export function projectFor<P extends { id: string }>(open: P[], joined: string[], asked?: string): P | null {
  const byId = (id?: string) => open.find((p) => p.id === id);
  return byId(asked) ?? byId(joined.find((id) => byId(id))) ?? (open.length === 1 ? open[0] : null);
}
