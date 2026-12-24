import { AuthCard, buttonClasses } from "@omelora/sunrise";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <AuthCard title="We can't find that page" description="The link may be wrong, or it may belong to a club or role you're not part of.">
      <a href="/" className={buttonClasses({ size: "lg" })}>Go home</a>
    </AuthCard>
  );
}
