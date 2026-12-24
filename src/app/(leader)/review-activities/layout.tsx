import { requirePermission } from "@/lib/team/guard";
export const metadata = {
  title: "Review Activities",
};

export default async function Layout({ children }: { children: React.ReactNode }) {
  await requirePermission("volunteers.manage", "/review-activities");
  return children;
}
