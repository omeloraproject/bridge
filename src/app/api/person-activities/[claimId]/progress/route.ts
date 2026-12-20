import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { getRecord, updateRecord, asStringArray, invalidateTable } from "@/lib/airtable/client";
import { isPartnership, isPartnerProgress } from "@/lib/partnerProgress";
import { withProjectLock } from "@/lib/activityLock";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ claimId: string }> }
) {
  const routeParams = await params;

  try {
    const session = await auth();
    const personId = session?.user?.personId;
    if (!personId) return NextResponse.json({ error: "Sign in is required." }, { status: 401 });

    const claimId = routeParams.claimId.trim();
    if (!/^rec[a-zA-Z0-9]+$/.test(claimId)) {
      return NextResponse.json({ error: "Signup not found." }, { status: 404 });
    }

    const body = await request.json().catch(() => null);
    const progress = body?.progress;
    if (!isPartnerProgress(progress)) {
      return NextResponse.json({ error: "Choose a valid progress status." }, { status: 422 });
    }

    return await withProjectLock(`partner-progress:${claimId}`, async () => {
      const claim = await getRecord<Record<string, unknown>>("Sign Ups", claimId);
      if (!claim || !asStringArray(claim.fields["Linked Person"]).includes(personId)) {
        return NextResponse.json({ error: "Signup not found." }, { status: 404 });
      }

      if (String(claim.fields.Status).toLowerCase() === "cancelled") {
        return NextResponse.json({ error: "This signup has been cancelled." }, { status: 409 });
      }

      const activityId = asStringArray(claim.fields["Linked Activity"])[0];
      const activity = activityId
        ? await getRecord<Record<string, unknown>>("Activities", activityId)
        : null;

      if (!activity || !isPartnership(activity.fields)) {
        return NextResponse.json({ error: "This is not a partnership activity." }, { status: 422 });
      }

      const fields: Record<string, string> = { "Partner Progress": progress };
      const today = new Date().toISOString().slice(0, 10);

      if (["Application Submitted", "Awaiting Selection"].includes(progress) &&
          !claim.fields["Application Submitted Date"]) {
        fields["Application Submitted Date"] = today;
      }

      if (["Accepted", "Onboarding", "Actively Volunteering"].includes(progress) &&
          !claim.fields["Acceptance Date"]) {
        fields["Acceptance Date"] = today;
      }

      await updateRecord("Sign Ups", claimId, fields);
      invalidateTable("Sign Ups");
      return NextResponse.json({ fields });
    });
  } catch (error) {
    console.error("[partner-progress]", error);
    return NextResponse.json({ error: "Unable to update your progress." }, { status: 500 });
  }
}
