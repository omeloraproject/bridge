import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/** Do one thing at a time for `key`. Inside, use `tx` for the database, never `prisma`: that would wait on itself. */
export function withLock<T>(key: string, work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
    return work(tx);
  }, { timeout: 60_000, maxWait: 20_000 });
}

export type EventKind =
  | "registration_started" | "registration_verified" | "registration_approved" | "registration_declined" | "policy_declined"
  | "club_activated" | "project_joined" | "leader_invited" | "leader_joined" | "leader_removed"
  | "fundraiser_created" | "fundraiser_submitted" | "fundraiser_changes" | "fundraiser_approved" | "fundraiser_published" | "fundraiser_ended" | "fundraiser_cancelled"
  | "cost_added" | "cost_decided" | "photos_sent" | "feedback_sent" | "reminders_off" | "reminders_on" | "contacted" | "contact_undone" | "money_arrived" | "money_undone";
type Event = { kind: EventKind; actor: "leader" | "staff" | "system"; teamId?: string | null; projectId?: string | null; registrationId?: string; fundraiserId?: string };
/** Remember that something happened. Pass `tx` inside withLock. */
export const log = (event: Event, db: Prisma.TransactionClient = prisma) => db.clubEvent.create({ data: event });
