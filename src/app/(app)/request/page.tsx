import { DashboardPage, LinkCard } from "@omelora/sunrise";
import { HOURS_REQUEST_FORM_URL } from "@/data/session";
import { textColor, typography } from "@/styles/typography";

export const metadata = {
  title: "Missing Hours?",
};

export default function RequestHoursPage() {
  return (
    <DashboardPage width="sm">
      <div>
        <h1 className={`${typography.pageTitle} ${textColor.primary}`}>
          Missing hours?
        </h1>
        <p className={`mt-2 ${typography.body} ${textColor.secondary}`}>
          Please use this form only if completed volunteer hours are missing from your Hours Summary. For an activity you&apos;ve signed up for, submit your work from My Activities instead. For any questions, email{" "}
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
        description="Request a review of hours that weren't credited"
      />
    </DashboardPage>
  );
}
