import { Facts } from "@/components/clubs/Facts";
import Link from "next/link";
import { DashboardHeader, DashboardPage, Row, Rows } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { dollars, shortDate } from "@/lib/clubs/domain";
import { GuestList } from "@/components/clubs/GuestList";
import { guestLists } from "@/lib/clubs/guests";
import { prisma } from "@/lib/prisma";
import { guest, handOut } from "../../actions";
import { loadFundraiser } from "../../load";

export const dynamic = "force-dynamic";
export const metadata = { title: "Orders" };

/** Who bought what, and who still needs theirs. */
export default async function OrdersPage({ params }: { params: Promise<{ team: string; id: string }> }) {
  const { me, f, base } = await loadFundraiser(params);
  if (f.sharedEventId) {
    const [lists, shared] = await Promise.all([guestLists({ fundraiserId: f.id }), prisma.sharedEvent.findUnique({ where: { id: f.sharedEventId }, select: { waiverUrl: true } })]);
    return (
      <DashboardPage>
        <p className="-mb-6 text-base"><Link className="font-medium text-link" href={base}>{f.title}</Link></p>
        <DashboardHeader title="Guest list" description="Members, friends and family attending with your club." />
        <GuestList lists={lists} act={guest.bind(null, f.teamId, f.id)} venueForm={!!shared?.waiverUrl} canEdit={me.canEdit} />
      </DashboardPage>
    );
  }
  const event = f.kind === "ticketed";
  const orders = f.payments.filter((p) => p.lines.length).sort((a, b) => a.buyerName.localeCompare(b.buyerName));
  const active = orders.filter((p) => p.refundedCents < p.grossCents), lines = active.flatMap((p) => p.lines);
  const count = (list: typeof lines) => list.reduce((n, l) => n + l.quantity, 0);
  return (
    <DashboardPage>
      <p className="-mb-6 text-base"><Link className="font-medium text-link" href={base}>{f.title}</Link></p>
      <DashboardHeader title={event ? "Guest list" : "Orders"} description={lines.length ? `${count(lines.filter((l) => l.fulfilledAt))} of ${count(lines)} ${event ? "checked in" : "fulfilled"}. Sorted by name.` : "No orders yet. They'll appear here as supporters pay."} />
      <Rows>{orders.flatMap((p) => p.lines.map((l) => {
        const refunded = p.refundedCents >= p.grossCents;
        return <Row key={l.id} title={<span className={refunded || l.fulfilledAt ? "text-muted-foreground" : ""}>{p.buyerName}</span>} text={<Facts items={[`${l.quantity} × ${l.name}`, dollars(l.totalCents), shortDate(p.paidAt)]} />}
          side={refunded ? "Refunded" : me.canEdit ? <ActionForm action={async () => { "use server"; return handOut(f.teamId, f.id, l.id, !l.fulfilledAt); }}><SubmitButton size="sm" variant={l.fulfilledAt ? "ghost" : "secondary"} aria-label={`${l.fulfilledAt ? "Undo" : event ? "Check in" : "Mark as fulfilled"}: ${p.buyerName}, ${l.name}`} pending="…">{l.fulfilledAt ? "Done. Undo?" : event ? "Check in" : "Mark as fulfilled"}</SubmitButton></ActionForm> : l.fulfilledAt ? "Done" : "Waiting"} />;
      }))}</Rows>
    </DashboardPage>
  );
}
