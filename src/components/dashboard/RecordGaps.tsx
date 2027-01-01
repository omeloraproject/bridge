import { SectionTitle, textLink } from "@omelora/sunrise";
import { currentDirector } from "@/lib/directorAuth";
import { findRecordGaps } from "@/lib/recordsCheck";

const SHOWN = 10;

/** Airtable records that are missing something, for the directors who can fix them. Nothing shows when there are none. */
export async function RecordGaps() {
  const gaps = await currentDirector({ admin: true }).then((director) => director ? findRecordGaps() : []).catch((error) => { console.error("[dashboard] records check", error); return null; });
  if (!gaps) return <p className="text-base text-muted-foreground">We couldn&apos;t check for incomplete records. Refresh to try again.</p>;
  if (!gaps.length) return null;
  return (
    <section>
      <SectionTitle>Records to complete</SectionTitle>
      <p className="mt-1 text-base text-muted-foreground">These records are missing information in Airtable.</p>
      <ul className="mt-2 divide-y divide-border">{gaps.slice(0, SHOWN).map((gap) => (
        <li key={gap.id} className="py-3">
          <a className={`${textLink} text-base`} href={gap.url} target="_blank" rel="noreferrer">{gap.label}</a>
          <p className="text-sm text-muted-foreground">{gap.problem}</p>
        </li>))}</ul>
      {gaps.length > SHOWN ? <p className="mt-2 text-sm text-muted-foreground">{gaps.length - SHOWN} more will appear here as these are completed.</p> : null}
    </section>
  );
}
