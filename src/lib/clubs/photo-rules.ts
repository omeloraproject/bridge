import type { FundraiserState } from "./follow-up.ts";

/** What a club can send after its event. No database here, so the form, the server and the tests share it. */
export const MAX_PHOTOS = 6;
/** Airtable takes up to 5 MB. The form shrinks photos well below this. */
export const MAX_PHOTO_BYTES = 3_500_000;
export const MAX_FEEDBACK = 2000;
/** The longest side, in pixels. Sharp enough for a full-size post. */
export const PHOTO_SIDE = 2160;

/** From the day of the event on, once its page has been live. */
export const canSendPhotos = (f: Pick<FundraiserState, "status" | "eventDate">, today: string) => f.status === "ended" || (f.status === "published" && !!f.eventDate && f.eventDate <= today);
/** Trust the bytes, not the name. The form always sends JPEG. */
export const isJpeg = (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
