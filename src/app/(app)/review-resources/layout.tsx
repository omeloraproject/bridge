import { notFound } from "next/navigation";
import { currentDirector } from "@/lib/directorAuth";

export const metadata = { title: "Review Resources" };

/** Directors only. To anyone else these pages don't exist. Each save checks again. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  if (!(await currentDirector())) notFound();
  return children;
}
