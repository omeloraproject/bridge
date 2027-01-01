import "server-only";
import type { ClubFundraiser, ClubFundraiserItem, ClubProfile } from "@prisma/client";
import { createRecord, updateRecord } from "@/lib/airtable/client";
import { tellStaff, trySendMail } from "@/lib/mail";
import { prisma } from "@/lib/prisma";
import { BRIDGE_URL, publicPage, SITE_URL } from "@/lib/urls";
import { leadersOf } from "./access";
import { available, ideaByKey, type SchoolType } from "./catalog";
import { log, type EventKind } from "./db";
import { daysText, GOAL_CENTS, inDays, openDays, ordersClose } from "./commit";
import { keepEventRecord } from "./event-record";
import { buttonFor, canMove, costsOf, freeSlug, isEditable, KIND_LABEL, longDate, moneyFor, pageTitle, problems, soldByItem, type Draft, type Kind, type Status } from "./domain";
import * as givebutter from "./givebutter";
import { POLICY } from "./policy";
import { ClubError, joinProject } from "./registration";
import { findProject, participationsOf, readFresh, str, today } from "./records";

export type Full = ClubFundraiser & { items: ClubFundraiserItem[] };

export const getProfile = (teamId: string) => prisma.clubProfile.findUnique({ where: { teamId } });
/** Agreed to today's policy, and told us what we need. */
export const isActivated = (p: ClubProfile | null) => !!p?.activatedAt && p.policyVersion === POLICY.version;

export const listFundraisers = (teamId: string) =>
  prisma.clubFundraiser.findMany({ where: { teamId }, orderBy: { createdAt: "desc" }, include: { items: { orderBy: { sort: "asc" } }, costs: true, payments: { include: { lines: true }, orderBy: { paidAt: "desc" } }, cover: { select: { updatedAt: true } } } });
export type Listed = Awaited<ReturnType<typeof listFundraisers>>[number];
export const listEveryFundraiser = (projectId: string) =>
  prisma.clubFundraiser.findMany({ where: { projectId }, orderBy: { createdAt: "desc" }, include: { items: { orderBy: { sort: "asc" } }, costs: true, payments: { include: { lines: true }, orderBy: { paidAt: "desc" } }, cover: { select: { updatedAt: true } } } });
export const getFundraiser = (id: string) =>
  prisma.clubFundraiser.findUnique({ where: { id }, include: { items: { orderBy: { sort: "asc" } }, costs: { orderBy: { createdAt: "asc" } }, payments: { include: { lines: true }, orderBy: { paidAt: "desc" } }, cover: { select: { updatedAt: true } } } });
export const summary = (f: Pick<Listed, "payments" | "costs" | "unitCostCents">) => ({ money: moneyFor(f.payments, costsOf(f)), sold: soldByItem(f.payments), unfulfilled: f.payments.filter((p) => p.refundedCents < p.grossCents).flatMap((p) => p.lines).filter((l) => l.itemId && !l.fulfilledAt).length });

export async function createFundraiser(input: { teamId: string; teamName: string; projectId: string; ideaKey: string; date: string; email: string; actor: "leader" | "staff" }) {
  const [profile, project, settings] = await Promise.all([getProfile(input.teamId), findProject(input.projectId), prisma.clubCatalogSetting.findMany()]);
  if (!isActivated(profile)) throw new ClubError("Finish setting up your club first.");
  if (!project?.open) throw new ClubError("This project is no longer accepting new fundraisers.");
  const idea = ideaByKey(input.ideaKey);
  if (!idea || !available(settings, project.id, profile!.schoolType as SchoolType).includes(idea)) throw new ClubError("That idea isn't available for your club. Please choose another.");
  const days = openDays(project, today());
  if (days.length && !inDays(input.date, days)) throw new ClubError(`Choose a date from ${daysText(days)}.`);
  // Joining the project is part of starting a fundraiser for it. It can't happen twice.
  const participationId = await joinProject(input.teamId, project.id, input.actor);
  const leader = (await leadersOf(input.teamId)).find((l) => l.email === input.email);
  const f = await prisma.clubFundraiser.create({ data: {
    teamId: input.teamId, teamName: input.teamName, projectId: project.id, projectName: project.name, participationId, ideaKey: idea.key, kind: idea.kind,
    title: idea.starter.title, description: idea.starter.description.replace("{project}", project.name), buttonText: idea.starter.button ?? null, eventDate: input.date || null, orderDeadline: idea.kind === "product" && input.date ? ordersClose(input.date, today()) || null : null, pickup: idea.starter.pickup, cancellation: idea.starter.cancellation,
    goalCents: GOAL_CENTS,
    contactName: leader?.name ?? null, contactEmail: leader?.email ?? null, createdBy: input.email,
    items: { create: idea.starter.items.map((item, sort) => ({ ...item, sort })) },
  } });
  await log({ kind: "fundraiser_created", actor: input.actor, teamId: f.teamId, projectId: f.projectId, fundraiserId: f.id });
  return f;
}

export const toDraft = (f: Full): Draft => ({
  kind: f.kind as Kind, title: f.title, description: f.description, buttonText: f.buttonText ?? "", eventDate: f.eventDate ?? "", startTime: f.startTime ?? "", endTime: f.endTime ?? "", location: f.location ?? "",
  pickup: f.pickup ?? "", orderDeadline: f.orderDeadline ?? "", contactName: f.contactName ?? "", contactEmail: f.contactEmail ?? "", cancellation: f.cancellation ?? "", goalCents: f.goalCents,
  items: f.items.map((i) => ({ id: i.id, name: i.name, description: i.description ?? "", priceCents: i.priceCents, quantity: i.quantity })),
});
export async function problemsWith(f: Full) {
  const project = await findProject(f.projectId);
  return problems(toDraft(f), { start: project?.start, end: project?.end }, today());
}

/** Save the form. Anything may be missing until it's submitted. */
export async function saveDraft(f: Full, draft: Omit<Draft, "kind">) {
  if (!isEditable(f.status)) throw new ClubError("This fundraiser is under review and can't be edited right now.");
  const { items, ...details } = draft;
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.clubFundraiser.updateMany({
      where: { id: f.id, status: f.status },
      // If a stopped publish already made a checkout, its prices may be wrong now. The next publish makes a new one.
      data: { ...details, givebutterId: null, givebutterCode: null, givebutterPath: null, advisorOkAt: null, advisorOkBy: null },
    });
    if (!count) throw new ClubError("This fundraiser has been updated since you opened it. Please refresh the page.");
    await tx.clubFundraiserItem.deleteMany({ where: { fundraiserId: f.id } });
    await tx.clubFundraiserItem.createMany({ data: items.map((i, sort) => ({ fundraiserId: f.id, name: i.name, description: i.description || null, priceCents: i.priceCents, quantity: i.quantity, sort })) });
  });
}

const EVENT: Partial<Record<Status, EventKind>> = { in_review: "fundraiser_submitted", changes_requested: "fundraiser_changes", approved: "fundraiser_approved", ended: "fundraiser_ended", cancelled: "fundraiser_cancelled" };
/** Change the status only if nobody else did first. */
async function move(f: ClubFundraiser, to: Status, by: "leader" | "staff", data: Partial<ClubFundraiser> = {}) {
  if (!canMove(f.status, to, by)) throw new ClubError("This fundraiser has been updated since you opened it. Please refresh the page.");
  const { count } = await prisma.clubFundraiser.updateMany({ where: { id: f.id, status: f.status }, data: { ...data, status: to } });
  if (!count) throw new ClubError("This fundraiser has been updated since you opened it. Please refresh the page.");
  if (EVENT[to]) await log({ kind: EVENT[to], actor: by, teamId: f.teamId, projectId: f.projectId, fundraiserId: f.id });
}

export async function submit(f: Full, by: "leader" | "staff") {
  const missing = await problemsWith(f);
  if (missing.length) throw new ClubError(missing[0].message);
  await move(f, "in_review", by, { submittedAt: new Date(), reviewNote: null });
  await tellStaff({ subject: `Review: ${f.title}, ${f.teamName}`, heading: `${f.teamName} submitted a fundraiser`, body: [f.title], action: { label: "Review fundraiser", url: `${BRIDGE_URL}/admin/clubs/fundraisers/${f.id}` } });
  await tellAdvisor(f);
}
/** Tell the advisor there's a plan to look at, and ask for a yes when the club needs one. `checked` is when we already approved it. */
export async function tellAdvisor(f: ClubFundraiser, checked = false) {
  const profile = await getProfile(f.teamId), advisor = profile?.advisorEmail, asks = advisorChecks(profile);
  if (advisor) await trySendMail({
    to: advisor, subject: asks ? `Please review ${f.teamName}'s ${checked ? "event" : "fundraiser"}` : `${f.teamName} is planning ${f.title}`, heading: checked ? `${f.teamName} would like to join ${f.title}` : `${f.teamName} submitted a fundraiser`,
    body: [checked ? `${f.title} is an event we're hosting for several clubs on ${longDate(f.eventDate!)} at ${f.location}. We book and pay for the venue, while each club sells its own tickets online and attends with its advisor or group lead${f.chaperoneName ? `, ${f.chaperoneName}` : ""}.` : `It's called ${f.title}${f.eventDate ? `, ${f.kind === "donation" ? "open until" : "planned for"} ${longDate(f.eventDate)}` : ""}. Our team is reviewing it now, and it hasn't been published yet.`, asks ? `It can't be published without your approval. Please review the date, location${checked ? " and prices" : ", prices and wording"}, then approve it on its page.${checked ? " Tickets will go on sale as soon as you do. Sign in with this email address, with no password needed." : ""}` : "You're welcome to review it. If it doesn't work for your school, you can withdraw your approval from the club's page.", ...(checked ? [`Our guide for advisors: ${SITE_URL}/advisors`, "If you don't advise this club, please reply and we'll remove you."] : [])],
    action: { label: asks ? "Review" : "View the plan", url: `${BRIDGE_URL}/clubs/${f.teamId}/fundraisers/${f.id}` },
  });
}
export const withdraw = (f: Full, by: "leader" | "staff") => move(f, "draft", by);

export const tellLeaders = async (f: ClubFundraiser, mail: { subject: string; heading: string; body: string[]; label: string }) =>
  Promise.all((await leadersOf(f.teamId)).map((l) => trySendMail({ to: l.email, subject: mail.subject, heading: mail.heading, body: mail.body, action: { label: mail.label, url: `${BRIDGE_URL}/clubs/${f.teamId}/fundraisers/${f.id}` } })));

export async function approve(f: Full, email: string) {
  const missing = await problemsWith(f);
  if (missing.length) throw new ClubError(`This fundraiser can't be approved yet. ${missing[0].message}`);
  await move(f, "approved", "staff", { approvedAt: new Date(), approvedBy: email, reviewNote: null });
  await tellLeaders(f, { subject: `${f.title} is approved`, heading: `${f.title} is approved`, body: ["Take a final look, then publish it. Your page, checkout and posters will be available right away."], label: "Publish your fundraiser" });
}
/** The advisor's yes to one fundraiser, as it was when they opened it. It also counts as a yes to the club if they hadn't answered. */
export async function advisorApprove(f: Full, seen: string, email: string) {
  const profile = await getProfile(f.teamId);
  if (profile?.advisorDecision === "no") throw new ClubError("You've withdrawn approval for this club. Please approve the club first from its page.");
  const { count } = await prisma.clubFundraiser.updateMany({ where: { id: f.id, status: { in: ["in_review", "approved"] }, submittedAt: new Date(seen) }, data: { advisorOkAt: new Date(), advisorOkBy: email } });
  if (!count) throw new ClubError("The club has updated this since you opened it. Please refresh the page and review it again.");
  if (profile?.advisorDecision !== "yes") await prisma.clubProfile.update({ where: { teamId: f.teamId }, data: { advisorDecision: "yes", advisorDecidedAt: new Date(), advisorDecidedBy: email, schoolPermission: "yes" } });
  // Nothing else has to happen before an event page opens, so it opens now. If the checkout doesn't answer, the club gets the email below and can press Publish.
  if (f.sharedEventId && f.status === "approved") try { await publish(f.id, "leader"); return; } catch (error) { console.error("[clubs] open after advisor", f.id, error); }
  await tellLeaders(f, { subject: `Your advisor approved ${f.title}`, heading: `Your advisor approved ${f.title}`, body: [f.status === "approved" ? "Our team has approved it as well, so you can publish it now." : "Our team is still reviewing it, and we'll email you when it's ready to publish."], label: "Open your fundraiser" });
}
export async function requestChanges(f: Full, note: string) {
  if (f.sharedEventId) throw new ClubError("This page is part of a shared event. Please edit the event instead.");
  if (note.trim().length < 5) throw new ClubError("Describe what needs to change.");
  await move(f, "changes_requested", "staff", { reviewNote: note.trim().slice(0, 1500) });
  await tellLeaders(f, { subject: `A change requested for ${f.title}`, heading: "Almost there", body: [`We've reviewed ${f.title}. Before it can be published, please make the following update:`, note.trim()], label: "Make the change" });
}

/** Does the advisor approve each fundraiser? Only at high schools, and unless the club told us they don't need to. */
export const advisorChecks = (p: ClubProfile | null) => p?.schoolType === "high-school" && p.advisorApproval !== "no";

/** What the school still has to say before a club can go live. Null when nothing is in the way. */
export function schoolBlock(p: ClubProfile | null, f: Pick<ClubFundraiser, "advisorOkAt">): "school" | "advisor" | "stopped" | null {
  if (p?.advisorDecision === "no") return "stopped";
  if (p?.schoolType === "high-school" && p.advisorDecision !== "yes") return "advisor";
  if (advisorChecks(p) && !f.advisorOkAt) return "advisor";
  return p?.schoolPermission === "yes" ? null : "school";
}
export const BLOCKED = {
  school: "Your school must approve online payments first. Once it has, please update your club details.",
  advisor: "Your advisor must approve it first. We've emailed them instructions.",
  stopped: "Your advisor has withdrawn approval. Please speak with them first.",
} as const;

/** Tickets and orders are paid on Stripe, from the public page itself, so they need no Givebutter form. Turn this on once Fundraise has its Stripe key. */
export const paysOnStripe = (kind: string) => kind !== "donation" && process.env.STRIPE_CHECKOUT === "1";

/**
 * Open the checkout, then the page. Each finished step is saved, so if Givebutter or Airtable is down halfway,
 * publishing again picks up where it stopped instead of making a second campaign.
 */
export async function publish(id: string, by: "leader" | "staff") {
  const f = await prisma.clubFundraiser.findUnique({ where: { id }, include: { items: { orderBy: { sort: "asc" } } } });
  if (!f) throw new ClubError("This fundraiser is no longer available.");
  if (f.status === "published") return;
  if (!canMove(f.status, "published", by)) throw new ClubError("This fundraiser must be approved first.");
  if (f.sharedEventId && (await prisma.sharedEvent.findUnique({ where: { id: f.sharedEventId } }))?.status !== "open") throw new ClubError("This event is no longer open.");
  const project = await findProject(f.projectId);
  // A shared event can finish what it started after a project stops taking new clubs.
  if (!project || (!project.open && !f.sharedEventId)) throw new ClubError("This project is no longer accepting new fundraisers.");
  const missing = problems(toDraft(f), project, today());
  if (missing.length) throw new ClubError(`${missing[0].message} Please ask us to return it so you can make changes.`);
  const block = schoolBlock(await getProfile(f.teamId), f);
  if (block) throw new ClubError(BLOCKED[block]);
  // One publish at a time. A claim older than two minutes belongs to a request that died.
  const claim = await prisma.clubFundraiser.updateMany({ where: { id, status: "approved", OR: [{ publishingAt: null }, { publishingAt: { lt: new Date(Date.now() - 120_000) } }] }, data: { publishingAt: new Date() } });
  if (!claim.count) throw new ClubError("Your fundraiser is being published. Please refresh the page in a few seconds.");
  try {
    // Saved outside one long transaction on purpose: a later failure must not forget what Givebutter already made.
    let { givebutterId, slug, airtableId } = f;
    const onStripe = paysOnStripe(f.kind);
    if (!givebutterId && !onStripe) {
      const c = await givebutter.createCampaign({ title: pageTitle(f.teamName, f.title), description: f.description, button: f.kind === "donation" ? null : buttonFor(f) });
      await prisma.clubFundraiser.update({ where: { id }, data: { givebutterId: c.id, givebutterCode: c.code } });
      givebutterId = c.id;
    }
    if (givebutterId && !onStripe) for (const item of f.items) if (!item.givebutterItemId) {
      const made = await givebutter.createItem(givebutterId, { ...item, physical: f.kind === "product" });
      await prisma.clubFundraiserItem.update({ where: { id: item.id }, data: { givebutterItemId: made } });
    }
    if (!slug) {
      const [old, own] = await Promise.all([readFresh("Team Fundraisers"), prisma.clubFundraiser.findMany({ where: { slug: { not: null } }, select: { slug: true } })]);
      slug = freeSlug(f.teamName, f.title, new Set([...old.map((r) => str(r.fields.Slug)), ...own.map((r) => r.slug!)]));
      await prisma.clubFundraiser.update({ where: { id }, data: { slug } });
    }
    const code = (await prisma.clubFundraiser.findUniqueOrThrow({ where: { id } })).givebutterCode;
    const fields = {
      Name: pageTitle(f.teamName, f.title), Slug: slug, "Linked Team": [f.teamId], "Linked Project": [f.projectId], ...(f.participationId ? { "Teams History": [f.participationId] } : {}),
      "Fundraising Goal": f.goalCents / 100, "Fundraiser Idea": f.title, "Fundraiser Type": { ticketed: "ticketed-event", product: "product-sale", donation: "donation" }[f.kind], ...(f.eventDate ? { "Fundraiser Date": f.eventDate } : {}),
      ...(givebutterId ? { "Givebutter Campaign ID": givebutterId, "Givebutter Code": code } : {}),
    };
    // Already there if an earlier try stopped after this step. The campaign may have changed since.
    if (airtableId) await updateRecord("Team Fundraisers", airtableId, fields, { typecast: true });
    else {
      airtableId = (await createRecord("Team Fundraisers", fields, { typecast: true })).id;
      await prisma.clubFundraiser.update({ where: { id }, data: { airtableId } });
    }
    const givebutterPath = givebutterId && !onStripe ? await givebutter.setOpen(givebutterId, true) : null;
    const { count } = await prisma.clubFundraiser.updateMany({ where: { id, status: "approved" }, data: { status: "published", givebutterPath, publishedAt: new Date(), publishError: null } });
    // Cancelled while we were working. Close the checkout again.
    if (!count) { if (givebutterId && !onStripe) await givebutter.setOpen(givebutterId, false); }
    // The advisor said no while we were working.
    else if ((await getProfile(f.teamId))?.advisorDecision === "no") await pauseClub(f.teamId, true);
    else {
      await log({ kind: "fundraiser_published", actor: by, teamId: f.teamId, projectId: f.projectId, fundraiserId: id });
      if (f.sharedEventId) await keepEventRecord(f.sharedEventId);
      await tellLeaders(f, { subject: `${f.title} is live`, heading: `${f.title} is live`, body: [`Your page is now live: ${publicPage(slug)}`, f.sharedEventId ? "Aim to sell your first five tickets in the next two days. Start by getting your own, then ask each officer to do the same. You'll find messages and posters in your workspace." : "We recommend sharing the link with ten people today. You'll find posters and captions in your workspace."], label: "Get your posters" });
    }
  } catch (error) {
    console.error("[clubs] publish stopped", id, error);
    await prisma.clubFundraiser.updateMany({ where: { id, status: "approved" }, data: { publishError: String(error instanceof Error ? error.message : error).slice(0, 500) } });
    throw new ClubError("We couldn't open the checkout, but nothing was lost. Please try again in a moment.");
  } finally {
    await prisma.clubFundraiser.update({ where: { id }, data: { publishingAt: null } });
  }
}

/**
 * An advisor's no closes every open page and checkout; their yes opens them again.
 * Our page closes first, so it stops even if Givebutter is down. Opening works the other way round.
 */
export async function pauseClub(teamId: string, pause: boolean) {
  const open = await prisma.clubFundraiser.findMany({ where: { teamId, status: "published", pausedAt: pause ? null : { not: null } } });
  const failed: string[] = [];
  for (const f of open) {
    if (pause) await prisma.clubFundraiser.update({ where: { id: f.id }, data: { pausedAt: new Date() } });
    // One made before Stripe can still have a Givebutter form. Close it, but never open it again.
    try { if (f.givebutterId && (pause || !paysOnStripe(f.kind))) await givebutter.setOpen(f.givebutterId, !pause); }
    catch (error) { console.error("[clubs] pause", f.id, error); failed.push(f.title); continue; }
    if (!pause) await prisma.clubFundraiser.updateMany({ where: { id: f.id, status: "published" }, data: { pausedAt: null } });
  }
  if (!pause && failed.length) throw new ClubError(`Your approval has been saved, but we couldn't reopen ${failed.join(" or ")}. Please try again in a moment.`);
  return { changed: open.length, failed };
}

/** Stop selling. Money already paid stays with the fundraiser. */
export async function finish(f: Full, to: "ended" | "cancelled", by: "leader" | "staff") {
  if (!canMove(f.status, to, by)) throw new ClubError("This fundraiser has been updated since you opened it. Please refresh the page.");
  // Close the checkout first, so nobody can pay for something we show as over.
  if (f.givebutterId && f.status === "published") await givebutter.setOpen(f.givebutterId, false);
  await move(f, to, by, { endedAt: new Date() });
  if (f.airtableId && to === "cancelled") await updateRecord("Team Fundraisers", f.airtableId, { Name: `${pageTitle(f.teamName, f.title)} (cancelled)` }).catch((e) => console.error("[clubs] cancel note", e));
}

/** Close one page by itself. When it was part of a shared event, the event's record loses that club right away. */
export async function finishOne(f: Full, to: "ended" | "cancelled", by: "leader" | "staff") {
  await finish(f, to, by);
  if (f.sharedEventId) await keepEventRecord(f.sharedEventId);
}

/** Ask Givebutter which payments have reached the bank. Returns how many newly have. Stripe (pi_) tells Fundraise by itself. */
export async function refreshSettlements(limit = 60) {
  const waiting = await prisma.clubPayment.findMany({ where: { settledAt: null, NOT: { id: { startsWith: "pi_" } } }, orderBy: { paidAt: "asc" }, take: limit });
  let settled = 0;
  for (const p of waiting) {
    if (p.refundedCents >= p.grossCents) continue;
    const s = await givebutter.settlement(p.id);
    if (s) { await prisma.clubPayment.update({ where: { id: p.id }, data: { payoutId: s.payoutId, settledAt: s.paidAt } }); settled++; }
  }
  return { checked: waiting.length, settled };
}

/** One club's workspace, all at once. */
export async function workspace(teamId: string) {
  const [profile, fundraisers, participations] = await Promise.all([getProfile(teamId), listFundraisers(teamId), participationsOf(teamId)]);
  return { profile, activated: isActivated(profile), fundraisers, participations };
}
export { KIND_LABEL, isEditable };
