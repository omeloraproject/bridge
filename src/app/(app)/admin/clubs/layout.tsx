import { notFound } from "next/navigation";
import { FundraisingNav } from "@/components/clubs/FundraisingNav";
import { staffPage } from "@/lib/clubs/access";

export const metadata = { title: "Fundraising" };

export default async function FundraisingLayout({ children }: { children: React.ReactNode }) {
  if (process.env.CLUBS_ENABLED !== "1") notFound();
  await staffPage();
  return <><FundraisingNav />{children}</>;
}
