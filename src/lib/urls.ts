import { BRAND } from "@omelora/sunrise/brand";

const clean = (url: string) => url.replace(/\/$/, "");
/** Where the three sites live. The variables only change for local work. */
export const SITE_URL = clean(process.env.SITE_URL || BRAND.siteUrl);
export const BRIDGE_URL = clean(process.env.BRIDGE_URL || BRAND.bridgeUrl);
export const FUNDRAISE_URL = clean(process.env.FUNDRAISE_URL || BRAND.fundraiseUrl);
/** The Instagram group chat for clubs, when a project doesn't have its own. Same as Fundraise's lib/fundraise/links.ts. */
export const GROUP_CHAT_URL = "https://ig.me/j/R0eD1X_8UJkpoYIA/";
export const publicPage = (slug: string) => `${FUNDRAISE_URL}/give/${slug}`;
