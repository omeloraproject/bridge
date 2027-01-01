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
const chat = (url = "") => (/^https:\/\//.test(url) ? url : "");
export const GROUP_CHAT_URL = chat(process.env.GROUP_CHAT_URL);
/** High school clubs can have their own chat. Without this setting everyone shares one. */
export const HIGH_SCHOOL_CHAT_URL = chat(process.env.HIGH_SCHOOL_CHAT_URL);
/** The chat this club should join: its fundraiser's own, then a high school's, then the project's, then everyone's. Empty when there isn't one. */
export const groupChat = (schoolType?: string | null, projectChat?: string | null, eventChat?: string | null) => eventChat || (schoolType === "high-school" && HIGH_SCHOOL_CHAT_URL) || projectChat || GROUP_CHAT_URL;
/** Where anyone can sign up for a shared event, whichever club they're with. */
export const ticketPage = (event: string) => `${FUNDRAISE_URL}/tickets/${event}`;
export const publicPage = (slug: string) => `${FUNDRAISE_URL}/give/${slug}`;
