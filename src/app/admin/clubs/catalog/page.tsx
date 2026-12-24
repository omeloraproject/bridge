import { Checkbox, Choice, ChoiceGroup, DashboardHeader, DashboardPage, Input } from "@omelora/sunrise";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { requireStaff } from "@/lib/clubs/access";
import { CATALOG } from "@/lib/clubs/catalog";
import { KIND_LABEL } from "@/lib/clubs/domain";
import { openProjects } from "@/lib/clubs/records";
import { prisma } from "@/lib/prisma";
import { saveIdea } from "../actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fundraiser ideas" };

export default async function CatalogPage() {
  await requireStaff();
  const [settings, projects] = await Promise.all([prisma.clubCatalogSetting.findMany(), openProjects()]);
  return (
    <DashboardPage>
      <DashboardHeader title="Fundraiser ideas" description="Choose what clubs can pick. Fundraisers that already started aren't affected." />
      <ul className="sr-rows">{CATALOG.map((idea) => {
        const s = settings.find((x) => x.key === idea.key), schools = s?.schoolTypes.length ? s.schoolTypes : idea.schools;
        return <li key={idea.key}><details><summary className="sr-row cursor-pointer"><span className="sr-row-main"><span className="sr-row-title">{idea.name}</span><span className="sr-row-text">{KIND_LABEL[idea.kind]}</span></span><span className="sr-row-side">{s?.enabled === false ? "Off" : "On"}</span></summary>
          <ActionForm className="pb-8" action={saveIdea.bind(null, idea.key)}>
            <Checkbox name="enabled" defaultChecked={s?.enabled ?? true}>Clubs can pick this</Checkbox>
            <ChoiceGroup legend="Kinds of school" columns={3}>{[["college", "College"], ["high-school", "High school"], ["other", "Other"]].map(([v, l]) => <Choice key={v} multiple name="schoolTypes" value={v} defaultChecked={(schools as string[]).includes(v)}>{l}</Choice>)}</ChoiceGroup>
            {projects.length ? <ChoiceGroup legend="Projects" hint="Leave empty for every project." columns={2}>{projects.map((p) => <Choice key={p.id} multiple name="projectIds" value={p.id} defaultChecked={s?.projectIds.includes(p.id)}>{p.name}</Choice>)}</ChoiceGroup> : null}
            <Input id={`note-${idea.key}`} label="Note clubs see" name="note" maxLength={400} defaultValue={s?.note ?? ""} /><div><SubmitButton variant="secondary">Save</SubmitButton></div>
          </ActionForm></details></li>;
      })}</ul>
    </DashboardPage>
  );
}
