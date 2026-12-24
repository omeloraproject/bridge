import Link from "next/link";
import { buttonClasses, DashboardHeader, DashboardPage } from "@omelora/sunrise";

export default function NotFound() {
  return (
    <DashboardPage width="sm">
      <DashboardHeader title="We can't find that" description="The link may be wrong, or you may not be a leader of this club anymore." />
      <div><Link href="/clubs" className={buttonClasses({ size: "lg" })}>Go to your club</Link></div>
    </DashboardPage>
  );
}
