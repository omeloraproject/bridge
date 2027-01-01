import { AuthCard, buttonClasses } from "@omelora/sunrise";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <AuthCard title="We couldn't find that page" description="The link may be incorrect, or you may not have access to this page.">
      <a href="/" className={buttonClasses({ size: "lg" })}>Return home</a>
    </AuthCard>
  );
}
