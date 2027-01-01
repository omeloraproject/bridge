import Link from "next/link";
import { Checkbox, Choice, ChoiceGroup, DashboardHeader, DashboardPage, Input } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { OpenRow } from "@/components/clubs/OpenRow";
import { staffPage } from "@/lib/clubs/access";
import { CATALOG } from "@/lib/clubs/catalog";
import { KIND_LABEL } from "@/lib/clubs/domain";
import { openProjects } from "@/lib/clubs/records";
import { prisma } from "@/lib/prisma";
import { saveIdea } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fundraiser ideas" };

export default async function CatalogPage() {
  const [, settings, projects] = await Promise.all([staffPage(), prisma.clubCatalogSetting.findMany(), openProjects()]);
  return (
    <DashboardPage width="lg">
      <p className="-mb-6 text-base"><Link className="font-medium text-link" href="/admin/clubs/events">Fundraisers</Link></p>
      <DashboardHeader title="Fundraiser ideas" description="Manage the fundraiser ideas available to clubs. Changes don't affect fundraisers already in progress." />
      <ul className="sr-rows">{CATALOG.map((idea) => {
        const s = settings.find((x) => x.key === idea.key), schools = s?.schoolTypes.length ? s.schoolTypes : idea.schools;
        return <li key={idea.key}><OpenRow title={idea.name} text={KIND_LABEL[idea.kind]} side={s?.enabled === false ? "Off" : "On"}>
          <ActionForm action={saveIdea.bind(null, idea.key)}>
            <Checkbox name="enabled" defaultChecked={s?.enabled ?? true}>Available to clubs</Checkbox>
            <ChoiceGroup legend="School types" columns={3}>{[["college", "College"], ["high-school", "High school"], ["other", "Other"]].map(([v, l]) => <Choice key={v} multiple name="schoolTypes" value={v} defaultChecked={(schools as string[]).includes(v)}>{l}</Choice>)}</ChoiceGroup>
            {projects.length ? <ChoiceGroup legend="Projects" hint="Leave blank to include every project." columns={2}>{projects.map((p) => <Choice key={p.id} multiple name="projectIds" value={p.id} defaultChecked={s?.projectIds.includes(p.id)}>{p.name}</Choice>)}</ChoiceGroup> : null}
            <Input id={`note-${idea.key}`} label="Note to clubs" name="note" maxLength={400} defaultValue={s?.note ?? ""} /><div><SubmitButton variant="secondary">Save</SubmitButton></div>
          </ActionForm></OpenRow></li>;
      })}</ul>
    </DashboardPage>
  );
}
