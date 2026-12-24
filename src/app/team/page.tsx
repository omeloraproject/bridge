import Link from "next/link";
import { DashboardHeader, DashboardPage, Notice, Row, Rows } from "@omelora/sunrise";
import { overview } from "@/lib/team/overview";
import { accessOf } from "@/lib/team/access";
import { requirePermission } from "@/lib/team/guard";

export const dynamic = "force-dynamic";

export default async function TeamOverview() {
  const email = await requirePermission("overview", "/team"), lines = await overview(email, (await accessOf(email)).permissions);
  return (
    <DashboardPage width="lg">
      <DashboardHeader title="Overview" description="What's waiting in each department." />
      {lines.length ? <Rows>{lines.map((l) => <Row key={l.name} link={Link} href={l.href} title={l.name} text={l.text} side={l.side} />)}</Rows> : <Notice>You can open Overview, but you don&apos;t have a department yet. Ask the Executive Director to add one.</Notice>}
    </DashboardPage>
  );
}
