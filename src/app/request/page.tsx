import { ClipboardList } from "lucide-react";
import { DashboardPage, LinkCard } from "@omelora/sunrise";
import { AppShell } from "@/components/AppShell";
import { HOURS_REQUEST_FORM_URL } from "@/data/session";
import { textColor, typography } from "@/styles/typography";

export const metadata = {
  title: "Missing Hours?",
};

export default function RequestHoursPage() {
  return (
    <AppShell>
      <DashboardPage width="sm">
        <div>
          <h1 className={`${typography.pageTitle} ${textColor.primary}`}>
            Missing hours?
          </h1>
          <p className={`mt-2 ${typography.body} ${textColor.secondary}`}>
            Use this form only when completed volunteer hours are missing from
            your Hours Summary. For a claimed activity, submit work from My
            Activities instead. Questions? Email{" "}
            <a
              href="mailto:volunteer@omelora.org"
              className="font-medium text-link underline underline-offset-2 hover:opacity-80"
            >
              volunteer@omelora.org
            </a>
            .
          </p>
        </div>

        <LinkCard
          href={HOURS_REQUEST_FORM_URL}
          external
          title="Report missing hours"
          description="Open the legacy form to request a review of missing credit"
          icon={<ClipboardList className="h-5 w-5" />}
          iconClassName="bg-primary text-primary-foreground"
        />
      </DashboardPage>
    </AppShell>
  );
}
