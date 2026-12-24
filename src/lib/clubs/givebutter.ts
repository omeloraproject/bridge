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

/** A hidden campaign for one fundraiser, so every payment on it belongs to that fundraiser. Nobody can pay yet. */
export async function createCampaign(input: { title: string; sells: boolean }) {
  const c = await call("/campaigns", { method: "POST", body: {
    type: input.sells ? "event" : "collect", title: input.title.slice(0, 150),
    settings: [{ name: "hide_fund", value: true }, { name: "disable_team_fundraising", value: true }],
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

/** Start or stop taking payments. PATCH is what production already uses for this. */
export const setOpen = (campaignId: string, open: boolean) => call(at(campaignId), { method: "PATCH", body: { published: open, public: false } });

/** When a payment reached the bank, or null if it hasn't. */
export async function settlement(transactionId: string): Promise<{ payoutId: string; paidAt: Date } | null> {
  const payoutId = (await call(`/transactions/${encodeURIComponent(transactionId)}`))?.payout_id;
  if (!payoutId) return null;
  const payout = await call(`/payouts/${encodeURIComponent(String(payoutId))}`);
  return typeof payout?.paid_at === "string" ? { payoutId: String(payoutId), paidAt: new Date(payout.paid_at) } : null;
}
