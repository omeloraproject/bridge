import { redirect } from "next/navigation";
import { AuthCard, buttonClasses, Notice } from "@omelora/sunrise";
import { auth } from "@/auth";
import { signOut } from "@/auth";
import { acceptInvite, readInvite } from "@/lib/clubs/registration";
import { attempt, field } from "@/lib/clubs/action";
import { ActionForm, SubmitButton } from "@/components/clubs/ActionForm";
import { Input } from "@omelora/sunrise";
import type { FormState } from "@/lib/clubs/form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Your invite" };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [invite, session] = await Promise.all([readInvite(token), auth()]);
  const email = session?.user?.email?.toLowerCase();
  if (!invite || invite.state === "expired") return (
    <AuthCard title={invite ? "This invitation has expired" : "This invitation is no longer valid"} description="The club leader who invited you can send a new one."><a className={buttonClasses({ size: "lg", variant: "outline" })} href="/signin">Sign in</a></AuthCard>
  );
  if (invite.state === "used") {
    if (email === invite.email) redirect(`/clubs/${invite.teamId}`);
    return <AuthCard title="This invitation has already been used" description="If you've already accepted it, sign in to view your club."><a className={buttonClasses({ size: "lg" })} href={`/signin?callbackUrl=/clubs`}>Sign in</a></AuthCard>;
  }
  if (!email) return (
    <AuthCard title={`Lead ${invite.teamName}`} description={<>{invite.invitedBy} invited you. Sign in as <strong className="font-medium text-foreground">{invite.email}</strong> to accept.</>}><a className={buttonClasses({ size: "lg" })} href={`/signin?callbackUrl=${encodeURIComponent(`/invite/${token}`)}`}>Sign in to accept</a></AuthCard>
  );
  if (email !== invite.email) return (
    <AuthCard title="This invitation was sent to someone else" description={<>It was sent to {invite.email}. You&apos;re signed in as {email}.</>}>
      <form action={async () => { "use server"; await signOut({ redirectTo: `/signin?callbackUrl=${encodeURIComponent(`/invite/${token}`)}` }); }}><SubmitButton size="lg" className="w-full">Use a different account</SubmitButton></form>
    </AuthCard>
  );
  async function accept(_: FormState, form: FormData): Promise<FormState> {
    "use server";
    const who = (await auth())?.user?.email?.toLowerCase();
    if (!who) redirect("/signin");
    return attempt(async () => { const teamId = await acceptInvite(token, who, field(form, "name", 120)); redirect(`/clubs/${teamId}`); });
  }
  return (
    <AuthCard title={`Lead ${invite.teamName}`} description="You'll be able to plan and share fundraisers and track your club's progress.">
      {invite.replaces ? <Notice>You&apos;re taking over this role. The previous leader will lose access once you accept.</Notice> : null}
      <ActionForm action={accept}><Input label="Your name" name="name" autoComplete="name" required maxLength={120} defaultValue={session?.user?.name ?? ""} /><SubmitButton size="lg">Accept</SubmitButton></ActionForm>
    </AuthCard>
  );
}
