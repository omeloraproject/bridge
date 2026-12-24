import { Checkbox, DashboardHeader, DashboardPage, Input, Rows, SectionTitle } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { fetchDirectors, getPersonByEmailDirect } from "@/lib/airtable/people";
import { shortDate } from "@/lib/clubs/domain";
import { prisma } from "@/lib/prisma";
import { requireExecutive } from "@/lib/team/guard";
import { EXECUTIVE, PERMISSIONS, PERMISSION_INFO, permissionsFor, type Permission } from "@/lib/team/permissions";
import { resetAccess, saveAccess } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Who sees what" };

export default async function AccessPage() {
  await requireExecutive();
  const [directors, saved] = await Promise.all([fetchDirectors(), prisma.teamAccess.findMany({ orderBy: { email: "asc" } })]);
  const emailOf = (p: { fields: { Email?: string } }) => p.fields.Email?.trim().toLowerCase() ?? "", known = new Set(directors.map(emailOf));
  const others = (await Promise.all(saved.filter((s) => !known.has(s.email)).map(async (s) => ({ email: s.email, person: await getPersonByEmailDirect(s.email) }))));
  const people = [...directors.map((person) => ({ email: emailOf(person), person })), ...others].filter((p) => p.email).map(({ email, person }) => {
    const row = saved.find((s) => s.email === email), name = [person?.fields["First Name"], person?.fields["Last Name"]].filter(Boolean).join(" ") || email;
    return { email, name, role: person?.role ?? "", row, has: permissionsFor({ role: person?.role, saved: row?.permissions }) };
  }).sort((a, b) => Number(b.role === EXECUTIVE) - Number(a.role === EXECUTIVE) || a.name.localeCompare(b.name));
  const summary = (has: Permission[]) => has.map((p) => PERMISSION_INFO[p].name).join(", ") || "Nothing on the team side";

  return (
    <DashboardPage width="lg">
      <DashboardHeader title="Who sees what" description="Pick which departments each person can open. Their own volunteering and clubs don't change." />
      <Rows>{people.map((p) => (
        <li key={p.email} className="border-b border-border py-5">
          {p.role === EXECUTIVE ? <Who {...p} text="Everything, always" /> : (
            <details className="group">
              <summary className="flex cursor-pointer list-none items-start justify-between gap-6 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden"><Who {...p} text={summary(p.has)} /><span className="shrink-0 pt-0.5 text-base font-medium text-link"><span className="group-open:hidden">Change</span><span className="hidden group-open:inline">Close</span><span className="sr-only"> access for {p.name}</span></span></summary>
              <div className="mt-5 flex flex-col gap-4 rounded-2xl bg-muted p-5 sm:p-7">
                <ActionForm action={saveAccess.bind(null, p.email)}><Choices has={p.has} /><div><SubmitButton>Save</SubmitButton></div></ActionForm>
                {p.row ? <ActionForm action={resetAccess.bind(null, p.email)}><p className="text-base text-muted-foreground">Set by {p.row.updatedBy} on {shortDate(p.row.updatedAt.toISOString().slice(0, 10))}.</p><div><SubmitButton variant="outline" size="sm">Use their role&apos;s usual access</SubmitButton></div></ActionForm> : null}
              </div>
            </details>
          )}
        </li>
      ))}</Rows>
      <section className="flex flex-col gap-5"><SectionTitle>Add someone</SectionTitle>
        <ActionForm action={saveAccess.bind(null, null)}><Input id="new-email" label="The email they sign in with" name="email" type="email" autoComplete="off" required /><Choices has={[]} /><div><SubmitButton>Give access</SubmitButton></div></ActionForm>
      </section>
    </DashboardPage>
  );
}

function Who({ name, role, text }: { name: string; role: string; text: string }) {
  return <span className="min-w-0"><span className="block text-base font-semibold">{name}</span><span className="mt-1 block text-base text-muted-foreground">{role ? `${role}. ` : ""}{text}</span></span>;
}
function Choices({ has }: { has: Permission[] }) {
  return <fieldset className="grid gap-x-8 gap-y-4 sm:grid-cols-2"><legend className="sr-only">Departments</legend>{PERMISSIONS.map((p) => <Checkbox key={p} name="permission" value={p} defaultChecked={has.includes(p)}><span className="block font-medium">{PERMISSION_INFO[p].name}</span><span className="block text-muted-foreground">{PERMISSION_INFO[p].about}</span></Checkbox>)}</fieldset>;
}
