import { BRAND } from "@omelora/sunrise/brand";

const clean = (url: string) => url.replace(/\/$/, "");
/** Where the three sites live. The variables only change for local work. */
export const SITE_URL = clean(process.env.SITE_URL || BRAND.siteUrl);
export const BRIDGE_URL = clean(process.env.BRIDGE_URL || BRAND.bridgeUrl);
export const FUNDRAISE_URL = clean(process.env.FUNDRAISE_URL || BRAND.fundraiseUrl);
/**
 * The Instagram group chat for clubs, when a project doesn't have its own. This code is public and students are in the
 * chat, so the invite link only lives in the GROUP_CHAT_URL setting. Without it, the chat isn't offered.
 */
export const GROUP_CHAT_URL = /^https:\/\//.test(process.env.GROUP_CHAT_URL ?? "") ? process.env.GROUP_CHAT_URL! : "";
export const publicPage = (slug: string) => `${FUNDRAISE_URL}/give/${slug}`;
