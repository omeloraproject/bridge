import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { getApplications } from "@/lib/applicationsCache";
import { isAssignedToReviewer, resolveReviewerIdentity } from "@/lib/reviewAssignee";
import { allowed } from "@/lib/team/guard";

export const metadata = {
  title: "Review Applications",
};

/** Reviewers are chosen per application in Airtable, and some aren't directors. They still see only their own. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  if (!(await allowed("volunteers"))) {
    const user = (await auth())?.user; if (!user) redirect("/signin");
    const me = await resolveReviewerIdentity(user);
    if (!(await getApplications("All")).some((a) => isAssignedToReviewer(a.assigneeIds, me))) notFound();
  }
  return children;
}
