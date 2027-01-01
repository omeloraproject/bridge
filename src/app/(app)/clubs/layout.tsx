import { notFound } from "next/navigation";

export const metadata = { title: "Clubs" };

export default function ClubsLayout({ children }: { children: React.ReactNode }) {
  if (process.env.CLUBS_ENABLED !== "1") notFound();
  return children;
}
