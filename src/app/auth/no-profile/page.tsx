import Link from "next/link";
import { AuthCard, buttonClasses } from "@omelora/sunrise";
import { JOIN_URL } from "@/lib/links";

export const metadata = { title: "No account found" };

export default function NoProfilePage() {
  return (
    <AuthCard title="We don't have an account for that email" description="Try the address you signed up with. If you're new, pick how you'd like to help."
      footer={<a className="font-medium text-link underline underline-offset-4" href="/signin">Try another email</a>}>
      <div className="flex flex-col gap-3">
        <Link className={buttonClasses({ size: "lg" })} href="/join">Register a club</Link>
        <a className={buttonClasses({ size: "lg", variant: "outline" })} href={JOIN_URL}>Join as a volunteer</a>
      </div>
      <p className="mt-4 text-sm text-muted-foreground">Already sent in the volunteer form? We&apos;ll email you when your account is ready.</p>
    </AuthCard>
  );
}
