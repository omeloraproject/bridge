import { requirePermission } from "@/lib/team/guard";
export const metadata = {
  title: "Review Hours",
};

export default async function Layout({ children }: { children: React.ReactNode }) {
  await requirePermission("volunteers", "/review-hours");
  return children;
}
