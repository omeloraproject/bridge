import { Facts } from "@/components/clubs/Facts";
import { Checkbox, DashboardHeader, DashboardPage, Input, Row, Rows, SectionTitle } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { leadersOf, memberships, requireClub } from "@/lib/clubs/access";
import { shortDate } from "@/lib/clubs/domain";
import { MAX_LEADERS } from "@/lib/clubs/registration";
import { prisma } from "@/lib/prisma";
import { cancelInvite, invite, removeLeader } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Leaders" };

export default async function PeoplePage({ params }: { params: Promise<{ team: string }> }) {
  const { team } = await params;
  const me = await requireClub(team);
  const [leaders, everyone, invites] = await Promise.all([leadersOf(team), memberships(), prisma.clubInvite.findMany({ where: { teamId: team, usedAt: null, expiresAt: { gt: new Date() } }, orderBy: { createdAt: "desc" } })]);
  const advisors = everyone.filter((m) => m.teamId === team && m.as === "advisor");
  return (
    <DashboardPage>
      <DashboardHeader title="Leaders" description="Leaders can plan and publish fundraisers and view the club's finances. Each person signs in with their own email address." />
      <section className="flex flex-col gap-3">
        <Rows>
          {leaders.map((l) => <Row key={l.email} title={l.email === me.email ? `${l.name} (you)` : l.name} text={<Facts items={[l.email, `Since ${shortDate(l.since)}`]} />} side={me.canEdit && (leaders.length > 1 || me.staff) ? (
            <ActionForm confirm={l.email === me.email ? "Step down as a leader? You'll lose access to this club." : `Remove ${l.name}? They'll lose access immediately.`} action={async () => { "use server"; return removeLeader(team, l.email); }}><SubmitButton size="sm" variant="ghost">{l.email === me.email ? "Step down" : "Remove"}</SubmitButton></ActionForm>
          ) : undefined} />)}
          {invites.map((i) => <Row key={i.id} title={i.email} text={`Invited, expires ${shortDate(i.expiresAt)}`} side={me.canEdit ? <ActionForm action={async () => { "use server"; return cancelInvite(team, i.id); }}><SubmitButton size="sm" variant="ghost">Cancel invite</SubmitButton></ActionForm> : "Invited"} />)}
        </Rows>
      </section>
      {me.canEdit ? (
        <section className="flex flex-col gap-4">
          <div><SectionTitle>Invite a leader</SectionTitle><p className="mt-1 text-base text-muted-foreground">Up to {MAX_LEADERS} leaders. Each invitation only works for the email address you enter.</p></div>
          <ActionForm action={invite.bind(null, team)}>
            <Input label="Their email" name="email" type="email" required maxLength={200} />
            {me.as === "leader" ? <Checkbox name="handover">This person is taking over my role, and I&apos;ll lose access once they accept.</Checkbox> : null}
            <div><SubmitButton pending="Sending…">Send invitation</SubmitButton></div>
          </ActionForm>
        </section>
      ) : null}
      {advisors.length ? <section className="flex flex-col gap-3"><SectionTitle>Advisors</SectionTitle><Rows>{advisors.map((a) => <Row key={a.termId} title={a.name} text={a.email} />)}</Rows></section> : null}
    </DashboardPage>
  );
}
