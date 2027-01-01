"use client";

import { BRAND } from "@omelora/sunrise/brand";
import { Facts } from "@/components/clubs/Facts";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { AuthCard, Button, Notice, textLink } from "@omelora/sunrise";
import { clearResourceCache } from "@/lib/useCachedResource";

type Props = {
  activityId: string;
  /** Set for an ongoing role, which someone joins once. */
  role: { title: string; organization: string; summary: string; time: string; training: boolean; website: string } | null;
  activity: { name: string; description: string | null; hours: number; variableHours: boolean; status: string | null; pastDue: boolean; partnerRun: boolean; partner: string | null } | null;
};

/** Descriptions can hold [text](url) links. Here only the words matter, since the full page is one click away. */
const plain = (text: string) => text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, "$1");

export function StartActivity({ activityId, activity, role }: Props) {
  const router = useRouter();
  const { data: session } = useSession();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const back = <Link href="/activities" className={textLink}>Go to My Activities</Link>;

  const signUp = async () => {
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/activities/${encodeURIComponent(activityId)}/claim`, { method: "POST" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "We couldn't sign you up. Please try again.");
      clearResourceCache("my-activities");
      const personId = session?.user?.personId;
      if (personId) clearResourceCache("dashboard");
      router.replace(`/activities/${encodeURIComponent(body.claimId)}`);
    } catch (err) {
      setSaving(false);
      setError(err instanceof Error ? err.message : "We couldn't sign you up. Please try again.");
    }
  };

  if (!activity) return <AuthCard title="Activity not found" description="This activity may have closed or been removed." footer={back}>{null}</AuthCard>;

  const status = activity.status?.trim().toLowerCase() ?? "", closed = activity.pastDue || !["open", "active", ...(role ? ["full"] : [])].includes(status);
  if (role) return (
    <AuthCard title={role.title} description={<Facts items={[role.time, "Online", "Ongoing"]} />} footer={back}>
      <div className="flex flex-col gap-5">
        <p className="text-base leading-relaxed">{role.summary}</p>
        {closed ? <Notice>This opportunity isn&apos;t open for new volunteers right now.</Notice> : <>
          <p className="text-base leading-relaxed text-muted-foreground">{role.training ? `You'll also need a free ${role.organization} account. They run their own ID check and training, and decide who can tutor.` : `${role.organization} accepts work from the public and isn't a formal partner of ${BRAND.name}.`} You only need to join once, and you can come back for as many assignments as you like.</p>
          <Button size="lg" className="w-full" onClick={signUp} disabled={saving}>{saving ? "Joining…" : "Join activity"}</Button>
        </>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </div>
    </AuthCard>
  );
  const who = activity.partner ?? "A partner organization";
  const facts = [
    activity.partnerRun ? `Run by ${activity.partner ?? "a partner organization"}` : `Run by ${BRAND.name}`,
    activity.variableHours ? "Hours vary" : activity.hours > 0 ? `${activity.hours} ${activity.hours === 1 ? "hour" : "hours"}` : null,
  ];
  return (
    <AuthCard title={activity.name} description={<Facts items={facts} />} footer={back}>
      <div className="flex flex-col gap-5">
        {activity.description && <p className="whitespace-pre-line text-base leading-relaxed">{plain(activity.description)}</p>}
        {closed ? <Notice>This activity isn&apos;t open for registration right now.</Notice> : <>
          <p className="text-sm text-muted-foreground">
            {activity.partnerRun
              ? `${who} selects and trains its own volunteers. After you sign up here, you'll receive a link to its application. Signing up doesn't guarantee a placement.`
              : "Next, you'll find instructions and a place to submit your work."}
          </p>
          <Button size="lg" className="w-full" onClick={signUp} disabled={saving}>{saving ? "Signing you up…" : "Sign up"}</Button>
        </>}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </div>
    </AuthCard>
  );
}
