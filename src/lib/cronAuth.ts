import { timingSafeEqual } from "node:crypto";

const same = (a: string, b: string) => { const [x, y] = [Buffer.from(a), Buffer.from(b)]; return x.length === y.length && timingSafeEqual(x, y); };
/** Vercel sends CRON_SECRET with each scheduled request (see vercel.json). */
export const isCron = (request: Request) => !!process.env.CRON_SECRET && same(request.headers.get("authorization") ?? "", `Bearer ${process.env.CRON_SECRET}`);
