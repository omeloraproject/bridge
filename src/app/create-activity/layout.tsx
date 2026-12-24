import { requirePermission } from "@/lib/team/guard";
import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Create Activity",
};

export default async function Layout({ children }: { children: ReactNode }) {
  await requirePermission("volunteers.manage", "/create-activity");
  return children;
}
