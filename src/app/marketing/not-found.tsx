import Link from "next/link";
import { buttonClasses, DashboardHeader, DashboardPage } from "@omelora/sunrise";

export default function NotFound() {
  return (
    <DashboardPage width="sm">
      <DashboardHeader title="We can't find that post" description="It may have been deleted." />
      <div><Link href="/marketing/studio" className={buttonClasses({ size: "lg" })}>Go to the Studio</Link></div>
    </DashboardPage>
  );
}
