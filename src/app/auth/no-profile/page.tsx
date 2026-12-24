import { AuthCard, buttonClasses } from "@omelora/sunrise";
import { APPLY_URL } from "@/lib/links";

export const metadata = { title: "No account found" };

export default function NoProfilePage() {
  return (
    <AuthCard title="We don't have an account for that email" description="Try the address you signed up with. If you're new, pick how you'd like to help."
      footer={<a className="font-medium text-link underline underline-offset-4" href="/signin">Try another email</a>}>
      <div className="flex flex-col gap-3">
        <a className={buttonClasses({ size: "lg" })} href="/join">Register a club</a>
        <a className={buttonClasses({ size: "lg", variant: "outline" })} href={APPLY_URL} target="_blank" rel="noopener noreferrer">Apply to volunteer</a>
      </div>
    </AuthCard>
  );
}
