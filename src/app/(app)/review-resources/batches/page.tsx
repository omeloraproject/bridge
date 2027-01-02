import Link from "next/link";
import { Badge, buttonClasses, DashboardHeader, DashboardPage, EmptyState, Row, Rows } from "@omelora/sunrise";
import { Facts } from "@/components/clubs/Facts";
import { ResourceNav } from "@/components/work/review/ResourceNav";
import { batches, placeName, stepsFor } from "@/lib/opportunities/distribution";
import { day } from "@/lib/opportunities/status";

export const dynamic = "force-dynamic";

export default async function Batches() {
  const all = await batches();
  return <DashboardPage width="lg">
    <DashboardHeader title="Batches" description="Group approved work, check that it's ready and download everything you need to send it." actions={all.length ? <Link className={buttonClasses({})} href="/review-resources/batches/new">New batch</Link> : undefined} />
    <ResourceNav here="batches" />
    {all.length ? <Rows>{all.map((b) => { const last = [...stepsFor(b.destination)].reverse().find(([k]) => b[k]); return <Row key={b.id} link={Link} href={`/review-resources/batches/${b.id}`} title={b.name} text={<Facts items={[placeName(b.destination), `${b._count.items} ${b._count.items === 1 ? "resource" : "resources"}`, `Made ${day(b.createdAt)}`]} />} side={<Badge variant={last ? "success" : "outline"}>{last?.[1] ?? (b.exportedAt ? "Downloaded" : "Preparing")}</Badge>} />; })}</Rows>
      : <EmptyState description="You haven't made any batches yet. Select approved work in Review, then choose Add to a batch." action={<Link className={buttonClasses({})} href="/review-resources?sent=ready">See what&apos;s ready</Link>} />}
  </DashboardPage>;
}
