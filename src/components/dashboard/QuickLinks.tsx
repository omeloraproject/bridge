import { volunteerQuickLinks } from "@/data/session";
import { LinkCard, SectionLabel } from "@omelora/sunrise";

export function QuickLinks() {
  return (
    <section className="flex flex-col gap-3">
      <SectionLabel className="px-1">Quick Links</SectionLabel>
      {volunteerQuickLinks.map((item) => (
        <LinkCard key={item.title} href={item.href} external title={item.title} description={item.description} />
      ))}
    </section>
  );
}
