import Link from "next/link";
import { buttonClasses, DashboardHeader, DashboardPage } from "@omelora/sunrise";

export default function NotFound() {
  return (
    <DashboardPage width="sm">
      <DashboardHeader title="We couldn't find that page" description="The link may be incorrect, or you may no longer have access to this club." />
      <div><Link href="/clubs" className={buttonClasses({ size: "lg" })}>Return to your club</Link></div>
    </DashboardPage>
  );
}
