import Link from "next/link";
import { AuthCard, buttonClasses } from "@omelora/sunrise";
import { JOIN_URL } from "@/lib/links";
import { CreateAccount } from "./CreateAccount";

export const metadata = { title: "No account found" };

export default function NoProfilePage() {
  return (
    <AuthCard title="We couldn't find an account for that email address" description="Please try the address you registered with. If you're new here, choose how you'd like to get involved."
      footer={<a className="font-medium text-link underline underline-offset-4" href="/signin">Try another email address</a>}>
      <div className="flex flex-col gap-3">
        <Link className={buttonClasses({ size: "lg" })} href="/join">Register a club</Link>
        <CreateAccount />
        <a className={buttonClasses({ size: "lg", variant: "outline" })} href={JOIN_URL}>Join as a volunteer</a>
      </div>
      <p className="mt-4 text-sm text-muted-foreground">If you&apos;ve already submitted a volunteer application, we&apos;ll email you when your account is ready.</p>
    </AuthCard>
  );
}
