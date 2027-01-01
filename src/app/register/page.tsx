import Link from "next/link";
import { redirect } from "next/navigation";
import { FormIntro, FormPage } from "@omelora/sunrise/forms";
import { BRAND } from "@omelora/sunrise/brand";
import { auth } from "@/auth";
import { opportunityBySlug, opportunityFor } from "@/lib/opportunities/catalog";
import { countries, registrationOpen } from "@/lib/opportunities/register";
import { safeNext } from "@/lib/sign-in-code";
import { JOIN_URL } from "@/lib/links";
import { SITE_URL } from "@/lib/urls";
import { RegisterForm } from "./RegisterForm";

export const metadata = { title: "Create your account" };
export const dynamic = "force-dynamic";

/** For someone who found an activity first. Once the code is right, they're back at the activity they chose. */
export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const asked = safeNext((await searchParams).next), path = asked.match(/^\/start\/([\w-]+)$/)?.[1];
  const role = path ? opportunityBySlug(path) ?? opportunityFor(path) : null, user = (await auth())?.user;
  if (user?.personId) redirect(asked);
  if (!registrationOpen()) redirect(JOIN_URL);
  return (
    <FormPage title="Create your account" action={<Link className="srf-share" href={`/signin?callbackUrl=${encodeURIComponent(asked)}`}>Sign in</Link>}>
      <FormIntro>
        <p>{role ? <>You&apos;re joining <strong>{role.title}</strong>. </> : null}Bridge is where you&apos;ll find your instructions, submit your work and keep a record of your service hours.</p>
      </FormIntro>
      <RegisterForm next={asked} activityId={role?.activityId ?? ""} countries={countries()} email={user?.email ?? ""} />
      <p className="srf-legal">{BRAND.legalLine} Read our <a href={`${SITE_URL}/privacy`}>privacy policy</a>.</p>
    </FormPage>
  );
}
