import { redirect } from "next/navigation";
import { Checkbox, Choice, ChoiceGroup, DashboardHeader, DashboardPage, Input, Textarea, textLink } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { requireClub } from "@/lib/clubs/access";
import { firstEvent } from "@/lib/clubs/events";
import { getProfile } from "@/lib/clubs/fundraisers";
import { POLICY } from "@/lib/clubs/policy";
import { openProjects } from "@/lib/clubs/records";
import { planOf } from "@/lib/clubs/registration";
import { saveSetup } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Set up your club" };

export default async function SetupPage({ params }: { params: Promise<{ team: string }> }) {
  const { team } = await params;
  const [me, p, projects, plan] = await Promise.all([requireClub(team), getProfile(team), openProjects(), planOf(team)]);
  // A shared event asks for what it needs itself.
  if (me.canEdit && !p?.activatedAt) { const event = await firstEvent(team); if (event) redirect(`/clubs/${team}/events/${event.slug}`); }
  const bookingUrl = projects.find((x) => x.bookingUrl)?.bookingUrl;
  const pick = (name: "schoolType" | "schoolPermission" | "phones" | "audienceSize" | "advisorApproval", value: string) => ({ name, value, required: true, defaultChecked: (p?.[name] === "not-asked" ? "asking" : p?.[name]) === value });
  return (
    <DashboardPage>
      <DashboardHeader title={p?.activatedAt ? "Club details" : `Welcome, ${me.club.name}`} description="Share a few details about your school so we can recommend fundraisers that are a good fit." />
      {bookingUrl && !p?.activatedAt ? <p className="-mt-4 text-base text-muted-foreground">Would you prefer to do this together? <a className={textLink} href={bookingUrl} target="_blank" rel="noopener noreferrer">Book a brief call</a>.</p> : null}
      <ActionForm action={saveSetup.bind(null, team)} className="gap-9">
        <fieldset disabled={!me.canEdit} className="group/setup flex min-w-0 flex-col gap-9">
          <ChoiceGroup legend="School type" columns={3}>
            <Choice {...pick("schoolType", "college")}>College</Choice><Choice {...pick("schoolType", "high-school")}>High school</Choice><Choice {...pick("schoolType", "other")}>Other</Choice>
          </ChoiceGroup>
          <ChoiceGroup legend="Can students use phones at school?" columns={3}>
            <Choice {...pick("phones", "allowed")}>Yes</Choice><Choice {...pick("phones", "limited")}>Only sometimes</Choice><Choice {...pick("phones", "not-allowed")}>No</Choice>
          </ChoiceGroup>
          <ChoiceGroup legend="How many people could your club reach?" hint="Include members, friends, family and anyone who might see a poster." columns={3}>
            <Choice {...pick("audienceSize", "small")}>Under 50</Choice><Choice {...pick("audienceSize", "medium")}>50 to 200</Choice><Choice {...pick("audienceSize", "large")}>More than 200</Choice>
          </ChoiceGroup>
          <div className="grid gap-5 sm:grid-cols-2">
            <Input label="Advisor's name" name="advisorName" defaultValue={p?.advisorName ?? ""} maxLength={120} hint="Required for high school clubs and optional for all others." />
            <Input label="Advisor's email" name="advisorEmail" type="email" defaultValue={p?.advisorEmail ?? ""} maxLength={200} hint="We'll email them right away. High school clubs need advisor approval before publishing a fundraiser." />
          </div>
          {/* Only high schools see this. The server checks it, since a hidden question can't be required. */}
          <div className="hidden group-has-[input[value=high-school]:checked]/setup:block">
            {p?.advisorApproval === "advisor" ? <p className="text-base text-muted-foreground">Your advisor has asked to approve each fundraiser before it&apos;s published.</p> : <ChoiceGroup legend="Does your advisor need to approve each fundraiser?" hint="If you're not sure, please check with them. Your advisor approves your club in either case and can change this setting later." columns={2}>
              <Choice {...pick("advisorApproval", "yes")} required={false} defaultChecked={p?.advisorApproval !== "no"}>Yes, each one</Choice><Choice {...pick("advisorApproval", "no")} required={false}>No, just the club</Choice>
            </ChoiceGroup>}
          </div>
          <Textarea label="Are there any school policies we should know about? (optional)" name="restrictions" defaultValue={p?.restrictions ?? ""} maxLength={1000} rows={3} placeholder="No outside food, events must end by 9 PM" />
          <section className="rounded-2xl bg-muted p-6 sm:p-8">
            <h2 className="text-xl font-semibold tracking-tight">{POLICY.headline}</h2>
            <p className="mt-2 text-base leading-relaxed text-muted-foreground">{POLICY.why}</p>
            <ul className="mt-4 flex list-disc flex-col gap-2 pl-5 text-base leading-relaxed">{POLICY.rules.map((rule) => <li key={rule}>{rule}</li>)}</ul>
            <div className="mt-6 flex flex-col gap-5">
              <ChoiceGroup legend="Has your school approved online payments?" columns={2}>
                <Choice {...pick("schoolPermission", "yes")}>Yes</Choice><Choice {...pick("schoolPermission", "asking")} hint="You can begin planning now. School approval is required before you publish.">Approval in progress</Choice>
              </ChoiceGroup>
              <Checkbox name="agree" required defaultChecked={p?.policyVersion === POLICY.version}>Our club will accept all payments online.</Checkbox>
            </div>
          </section>
        </fieldset>
        {me.canEdit ? <div><SubmitButton size="lg">{p?.activatedAt ? "Save" : plan?.idea && plan.date ? "Save and see your page" : "Save and find a fundraiser"}</SubmitButton></div> : null}
      </ActionForm>
    </DashboardPage>
  );
}
