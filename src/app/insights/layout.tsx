import { requirePermission } from "@/lib/team/guard";
import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Insights",
};

export default async function Layout({ children }: { children: ReactNode }) {
  await requirePermission("volunteers.manage", "/insights");
  return children;
}
