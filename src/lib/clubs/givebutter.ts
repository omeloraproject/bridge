import "server-only";

const API = () => process.env.GIVEBUTTER_API_URL || "https://api.givebutter.com/v1";

async function call(path: string, init?: { method: string; body: unknown }) {
  const key = process.env.GIVEBUTTER_API_KEY;
  if (!key) throw new Error("Givebutter isn't connected: GIVEBUTTER_API_KEY is missing");
  const res = await fetch(API() + path, {
    method: init?.method ?? "GET", cache: "no-store", signal: AbortSignal.timeout(20_000),
    headers: { Authorization: `Bearer ${key}`, Accept: "application/json", "Content-Type": "application/json" },
    body: init ? JSON.stringify(init.body) : undefined,
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Givebutter ${init?.method ?? "GET"} ${path} failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
  const body = (await res.json()) as Record<string, unknown>;
  return (body.data ?? body) as Record<string, unknown>;
}
const at = (id: string) => `/campaigns/${encodeURIComponent(id)}`;

/** Givebutter shows a page's story as formatted text, so keep the club's paragraphs and make anything else plain. */
const story = (text: string) => text.trim().split(/\n\s*\n/).map((p) => `<p>${p.trim().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>")}</p>`).join("");

/** Optional tips for Givebutter. While they're on, it charges us no platform fee, and newer accounts pay no card fee either. */
const TIPS_ON = { name: "remove_tips_increase_fee", value: false };

/** A hidden campaign for one fundraiser, so every payment on it belongs to that fundraiser. Nobody can pay yet. `button` replaces Givebutter's "Donate & Tickets", and is null for donations. */
export async function createCampaign(input: { title: string; description: string; button: string | null }) {
  const c = await call("/campaigns", { method: "POST", body: {
    type: input.button ? "event" : "collect", title: input.title.slice(0, 150), description: story(input.description),
    settings: [{ name: "hide_fund", value: true }, { name: "disable_team_fundraising", value: true }, TIPS_ON, ...(input.button ? [{ name: "custom_donate_text", value: input.button }] : [])],
  } });
  if (!c?.id || !c.code) throw new Error("Givebutter didn't return the new campaign");
  return { id: String(c.id), code: String(c.code) };
}

/** A ticket or product. Givebutter enforces the limit at checkout, so two buyers can't both get the last one. */
export async function createItem(campaignId: string, item: { name: string; description: string | null; priceCents: number; quantity: number | null; physical: boolean }) {
  const made = await call(`${at(campaignId)}/items/tickets`, { method: "POST", body: {
    name: item.name, description: item.description ?? undefined, price: item.priceCents / 100,
    total_quantity: item.quantity ?? undefined, subtype: item.physical ? "physical" : "digital", active: true,
  } });
  if (!made?.id) throw new Error("Givebutter didn't return the new item");
  return String(made.id);
}

/** The address Fundraise sends people to when they pay. */
const payLink = (path: string) => `${(process.env.GIVEBUTTER_CHECKOUT_URL || "https://givebutter.com").replace(/\/$/, "")}/${encodeURIComponent(path)}`;
/** The end of the page's own address. Givebutter makes it from the title and the code, and the code alone leads nowhere. */
const pathOf = (url: unknown) => (typeof url === "string" && URL.canParse(url) ? decodeURIComponent(new URL(url).pathname.split("/").filter(Boolean).at(-1) ?? "") : "");

/**
 * Start or stop taking payments. Opening checks that people can really reach the page, because Givebutter can
 * accept the change and still have nothing at the link. Without this, a fundraiser goes live with a dead button.
 * Returns the end of the page's address, for the link buyers use.
 */
export async function setOpen(campaignId: string, open: boolean): Promise<string | null> {
  const c = await call(at(campaignId), { method: "PUT", body: { published: open, public: false } });
  if (!open) return null;
  const path = pathOf(c?.url);
  if (!c || !path) throw new Error(`Givebutter gave no address for campaign ${campaignId}`);
  const link = payLink(path);
  for (let tries = 0; tries < 3; tries++) {
    if (tries) await new Promise((done) => setTimeout(done, 1500));
    // Only a clear "not found" counts. Givebutter turning away our server says nothing about buyers.
    if ((await fetch(link, { cache: "no-store", signal: AbortSignal.timeout(10_000) }).catch(() => null))?.status !== 404) return path;
  }
  throw new Error(`Nothing at ${link}. Givebutter says campaign ${campaignId} is "${c.status}" at ${c.url}`);
}

/** When a payment reached the bank, or null if it hasn't. */
export async function settlement(transactionId: string): Promise<{ payoutId: string; paidAt: Date } | null> {
  const payoutId = (await call(`/transactions/${encodeURIComponent(transactionId)}`))?.payout_id;
  if (!payoutId) return null;
  const payout = await call(`/payouts/${encodeURIComponent(String(payoutId))}`);
  return typeof payout?.paid_at === "string" ? { payoutId: String(payoutId), paidAt: new Date(payout.paid_at) } : null;
}
