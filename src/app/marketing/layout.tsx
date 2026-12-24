import { AppShell } from "@/components/AppShell";
import { requireMarketing } from "@/lib/marketing/access";

export const metadata = { title: "Marketing" };

export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  await requireMarketing();
  return <AppShell>{children}</AppShell>;
}
