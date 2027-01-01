"use server";
import { redirect } from "next/navigation";
import { attempt, field } from "@/lib/clubs/action";
import type { FormState } from "@/lib/clubs/form";
import { readReviews } from "@/lib/opportunities/ai";
import { addTopic, addUsage, changeTopic, deleteBatch, fillBatch, forReview, idsIn, keepSuggestions, placeItem, recordStep, removeItem, removeUsage } from "@/lib/opportunities/distribution";
import { addNote, assign, decide, DECISIONS, director, recordDelivery, removeDelivery, setCollection, tellPublished, type Decision, type StageKey } from "@/lib/opportunities/review";
import { WorkError } from "@/lib/opportunities/work";

export const assignTo = async (id: string, mine: boolean) => attempt(async () => { await assign(await director(), id, mine); });
export const saveDecision = async (id: string, version: number, _: FormState, form: FormData) => attempt(async () => {
  const decision = field(form, "decision") as Decision;
  if (!DECISIONS.includes(decision)) throw new WorkError("Choose a decision.");
  await decide(await director(), id, version, decision, field(form, "note", 5000), form.get("email") === "on");
  return { done: decision === "approved" ? "Approved" : decision === "changes" ? "Sent back for changes" : "Marked as not accepted" };
});
export const saveNote = async (id: string, _: FormState, form: FormData) => attempt(async () => { await addNote(await director(), id, field(form, "note", 5000)); return { done: "Note added" }; });
export const saveCollection = async (id: string, _: FormState, form: FormData) => attempt(async () => { await director(); await setCollection(id, field(form, "collection")); return { done: "Saved" }; });
export const saveDelivery = async (id: string, _: FormState, form: FormData) => attempt(async () => {
  const organization = field(form, "organization"), stage = field(form, "stage") as StageKey, url = field(form, "url", 500);
  await recordDelivery(await director(), id, { organization, stage, on: field(form, "on"), url, reference: field(form, "reference", 300) });
  if (stage === "published" && form.get("email") === "on") await tellPublished([id], organization, url);
  return { done: "Saved" };
});
export const dropDelivery = async (id: string, delivery: string) => attempt(async () => { await removeDelivery(await director(), id, delivery); return { done: "Removed" }; });

// ── AI suggestions ──
export const saveSuggestions = async (ids: string[], text: string) => attempt(async () => {
  const by = await director(), works = await forReview(idsIn(ids)), { reviews } = readReviews(text.slice(0, 400_000), works);
  if (!reviews.length) throw new WorkError("There are no reviews we can save in that answer.");
  await keepSuggestions(by, reviews);
  return { ok: `Saved suggestions for ${reviews.length} ${reviews.length === 1 ? "submission" : "submissions"}. Nothing has been decided. Open each one to make your decision.` };
});

// ── Batches ──
export const makeBatch = async (ids: string[], _: FormState, form: FormData) => attempt(async () => {
  const by = await director(), into = field(form, "into");
  const id = await fillBatch(by, into && into !== "new" ? { id: into } : { name: field(form, "name", 120), destination: field(form, "destination") }, idsIn(ids));
  redirect(`/review-resources/batches/${id}`);
});
export const dropItem = async (id: string, work: string) => attempt(async () => { await director(); await removeItem(id, work); return { done: "Removed" }; });
export const saveItemCollection = async (id: string, work: string, _: FormState, form: FormData) => attempt(async () => { await director(); await placeItem(id, work, field(form, "collection")); return { done: "Saved" }; });
export const dropBatch = async (id: string) => attempt(async () => { await director(); await deleteBatch(id); redirect("/review-resources/batches"); });
export const saveStep = async (id: string, _: FormState, form: FormData) => attempt(async () => {
  const step = field(form, "step"), url = field(form, "url", 500), sent = await recordStep(await director(), id, step, field(form, "on"), url);
  if (step === "publishedAt" && form.get("email") === "on") await tellPublished(sent.works, sent.where, url);
  return { done: "Saved" };
});

// ── Impact ──
export const saveUsage = async (_: FormState, form: FormData) => attempt(async () => {
  await addUsage(await director(), { organization: field(form, "organization", 160), kind: field(form, "kind"), count: field(form, "count"), basis: field(form, "basis"), source: field(form, "source", 400), from: field(form, "from"), to: field(form, "to"), note: field(form, "note", 1000), workId: field(form, "workId") });
  return { done: "Added" };
});
export const dropUsage = async (id: string) => attempt(async () => { await director(); await removeUsage(id); return { done: "Removed" }; });

// ── Assignments ──
export const saveTopic = async (_: FormState, form: FormData) => attempt(async () => { await addTopic(await director(), field(form, "role"), field(form, "title", 160), field(form, "detail", 600), Number(field(form, "capacity"))); return { done: "Added" }; });
export const openTopic = async (id: string, open: boolean) => attempt(async () => { await director(); await changeTopic(id, { open }); return { done: open ? "Open again" : "Closed" }; });
export const resizeTopic = async (id: string, _: FormState, form: FormData) => attempt(async () => { await director(); await changeTopic(id, { capacity: Number(field(form, "capacity")) }); return { done: "Saved" }; });
