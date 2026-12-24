"use server";
import { createRecord } from "@/lib/airtable/client";
import { trySendMail } from "@/lib/mail";
import { prisma } from "@/lib/prisma";
import { attempt, field } from "@/lib/clubs/action";
import { requireStaff } from "@/lib/clubs/access";
import { ideaByKey } from "@/lib/clubs/catalog";
import { log, withLock } from "@/lib/clubs/db";
import { dollars } from "@/lib/clubs/domain";
import type { FormState } from "@/lib/clubs/form";
import { approve, finish, getFundraiser, refreshSettlements, requestChanges } from "@/lib/clubs/fundraisers";
import { findProject, getClub, readFresh, str } from "@/lib/clubs/records";
import { approveRegistration, ClubError, declineRegistration } from "@/lib/clubs/registration";
import { BRIDGE_URL } from "@/lib/urls";

// Every action checks for staff itself. A page being hidden isn't protection.

export async function decide(id: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const by = await requireStaff();
    if (field(form, "decision", 10) === "decline") { await declineRegistration(id, field(form, "note", 600), by); return; }
    const teamId = field(form, "teamId", 20);
    if (!teamId) throw new ClubError("Pick which club this is.");
    await approveRegistration(id, { teamId, by, actor: "staff", endOthers: form.get("endOthers") === "on" });
  });
}

/** A link that lets a club's first leader straight in. Same Recruitments links liaisons already send. */
export async function inviteClub(_: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const by = await requireStaff();
    const project = await findProject(field(form, "projectId", 20)), name = field(form, "name", 160), picked = field(form, "teamId", 20);
    if (!project?.open) throw new ClubError("Pick an open project.");
    const url = await withLock("clubs:admit", async () => {
      let club = picked ? await getClub(picked) : null;
      if (!club) {
        if (!name) throw new ClubError("Pick a club or type a new name.");
        if ((await readFresh("Teams")).some((t) => str(t.fields["Team Name"]).toLowerCase() === name.toLowerCase())) throw new ClubError("We already have a club with that name. Pick it from the list.");
        const made = await createRecord("Teams", { "Team Name": name, Status: "Approved", Notes: `Invited by ${by}` });
        club = { id: made.id, name, location: "" };
      }
      const row = await createRecord("Recruitments", { "Club Name": club.name, Project: [project.id], Team: [club.id] });
      return `${BRIDGE_URL}/join/${project.slug || project.id}?invite=${row.id.slice(3)}`;
    });
    return { ok: `Send this link to the club's leader: ${url}` };
  });
}

async function find(id: string) { const f = await getFundraiser(id); if (!f) throw new ClubError("That fundraiser isn't here anymore."); return f; }

export async function review(id: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const by = await requireStaff(); const f = await find(id);
    if (field(form, "decision", 10) === "approve") await approve(f, by); else await requestChanges(f, field(form, "note", 1500));
  });
}
export async function cancelLive(id: string): Promise<FormState> {
  return attempt(async () => { await requireStaff(); await finish(await find(id), "cancelled", "staff"); });
}

const COST_MOVES: Record<string, string[]> = { requested: ["approved", "declined"], approved: ["paid", "declined"], declined: ["approved"], paid: [] };
/** Record a decision. "Paid" means someone already paid it another way. */
export async function decideCost(costId: string, to: "approved" | "declined" | "paid"): Promise<FormState> {
  return attempt(async () => {
    const by = await requireStaff();
    const cost = await prisma.clubCost.findUnique({ where: { id: costId }, include: { fundraiser: true } });
    if (!cost || !COST_MOVES[cost.status]?.includes(to)) throw new ClubError("This was already decided. Refresh the page.");
    const { count } = await prisma.clubCost.updateMany({ where: { id: costId, status: cost.status }, data: { status: to, decidedBy: by } });
    if (!count) throw new ClubError("This was already decided. Refresh the page.");
    await log({ kind: "cost_decided", actor: "staff", teamId: cost.fundraiser.teamId, projectId: cost.fundraiser.projectId, fundraiserId: cost.fundraiserId });
    if (to !== "paid") await trySendMail({ to: cost.createdBy, subject: `${cost.label}: ${to === "approved" ? "approved" : "not approved"}`, heading: to === "approved" ? "We'll cover it" : "We can't cover this one", body: [`${cost.label}, ${dollars(cost.amountCents)}.`, to === "approved" ? "We'll arrange the payment with the venue or seller. Please don't pay it yourself." : "Reply to this email if you'd like to talk through other options."], action: { label: "Open your fundraiser", url: `${BRIDGE_URL}/clubs/${cost.fundraiser.teamId}/fundraisers/${cost.fundraiserId}` } });
  });
}

export async function checkBank(): Promise<FormState> {
  return attempt(async () => { await requireStaff(); const r = await refreshSettlements(); return { ok: r.checked ? `Checked ${r.checked} payments. ${r.settled} more reached the bank.` : "Everything we know about is already in the bank." }; });
}

export async function saveIdea(key: string, _: FormState, form: FormData): Promise<FormState> {
  return attempt(async () => {
    const by = await requireStaff();
    if (!ideaByKey(key)) throw new ClubError("That idea doesn't exist.");
    const list = (name: string, max: number) => form.getAll(name).filter((v): v is string => typeof v === "string").slice(0, max);
    const data = { enabled: form.get("enabled") === "on", projectIds: list("projectIds", 20), schoolTypes: list("schoolTypes", 3).filter((s) => ["college", "high-school", "other"].includes(s)), note: field(form, "note", 400) || null, updatedBy: by };
    if (data.enabled && !data.schoolTypes.length) throw new ClubError("Pick at least one kind of school, or turn the idea off.");
    await prisma.clubCatalogSetting.upsert({ where: { key }, create: { key, ...data }, update: data });
    return { ok: "Saved." };
  });
}
