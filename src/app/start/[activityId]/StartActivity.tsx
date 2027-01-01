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
  activity: { name: string; description: string | null; hours: number; variableHours: boolean; status: string | null; pastDue: boolean; partnerRun: boolean; partner: string | null } | null;
};

/** Descriptions can hold [text](url) links. Here only the words matter, since the full page is one click away. */
const plain = (text: string) => text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, "$1");

export function StartActivity({ activityId, activity }: Props) {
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

  const closed = activity.pastDue || !["open", "active"].includes(activity.status?.trim().toLowerCase() ?? "");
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
