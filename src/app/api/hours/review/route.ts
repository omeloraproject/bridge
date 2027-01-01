import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { withProjectLock } from "@/lib/activityLock";
import {
  getPersonById,
  fetchHoursRequestById,
  updateHoursStatus,
  type HoursRequest,
  type ReviewUpdateMeta,
} from "@/lib/airtable";
import {
  refreshHoursCache,
} from "@/lib/hoursCache";
import { emailLink } from "@/lib/links";
import {
  sendHoursApprovedEmail,
  sendHoursRejectedEmail,
} from "@/lib/email";
import { currentDirector } from "@/lib/directorAuth";
import { canReviewHoursAssignment } from "@/lib/reviewAssignee";
import { submissionValidationError } from "@/lib/workReview";
import { hoursDecided } from "@/lib/opportunities/work";

export const dynamic = "force-dynamic";

const DEFAULT_REJECT_REASON =
  "After review, this submission could not be approved. Please check your proof and details, then resubmit if needed.";

type ActionBody = {
  action: "approve" | "reject";
  hoursId: string;
  /** Approve rating or reject reason label. */
  choice?: string;
  note?: string;
  /** Reviewer-set hours, overriding what the volunteer requested. */
  hours?: number;
  /** @deprecated use choice */
  reason?: string;
};

/** Accept only a sane, finite hours value; anything else leaves Hours untouched. */
function parseHoursOverride(value: unknown): number | undefined {
  const n = typeof value === "string" ? Number(value) : value;
  if (typeof n !== "number" || !Number.isFinite(n) || n < 0 || n > 1000) {
    return undefined;
  }
  return Math.round(n * 100) / 100;
}

function bridgeHoursUrl() {
  // Was built from AUTH_URL/NEXTAUTH_URL, which is http://localhost:3000 in
  // development — so reviewing hours against a dev server emailed volunteers a
  // "View Update" button pointing at localhost. Emailed links never come from
  // auth config now; see lib/links.ts.
  return emailLink("/summary");
}

/**
 * POST /api/hours/review
 * Background steps after optimistic UI update.
 */
export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: ActionBody;
  try {
    body = (await request.json()) as ActionBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body || typeof body !== "object" || typeof body.hoursId !== "string" || !body.hoursId.trim() || (body.action !== "approve" && body.action !== "reject")) {
    return NextResponse.json(
      { error: "Missing action or hoursId" },
      { status: 400 }
    );
  }
  const { action, hoursId } = body;
  if ([body.choice, body.note, body.reason].some((value) => value != null && (typeof value !== "string" || value.length > 5000))) {
    return NextResponse.json({ error: "Invalid review notes" }, { status: 400 });
  }

  // Told after the lock is released. Both need a database connection, and a small server may only have one.
  let tell: (() => Promise<void>) | null = null;
  const response = await withProjectLock(`hours-review:${hoursId}`, async () => {
    try {
      const [reviewer, row] = await Promise.all([currentDirector({ fresh: true }), fetchHoursRequestById(hoursId)]);
      if (!reviewer) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      if (!row || !canReviewHoursAssignment(row.assigneeIds, reviewer)) {
        return NextResponse.json(
          { error: "Hours request not found" },
          { status: 404 }
        );
      }
      if (row.status !== "Submitted") {
        return NextResponse.json({ error: "This request has already been reviewed or is not ready for review" }, { status: 409 });
      }

      if (action === "approve") {
        if (row.workType === "Letter Writing") {
          const count = row.submissions.length;
          if (count < 3 || count % 3 !== 0 || count !== row.quantity || row.submissions.some((letter) => !letter.content?.trim())) {
            return NextResponse.json({ error: "A letter batch must contain complete groups of three typed letters." }, { status: 422 });
          }
          if (row.requestedHours !== count / 3) return NextResponse.json({ error: "Letter hours do not match the submitted letter count." }, { status: 422 });
        }
        if (row.workType === "Service Evidence" && !row.proofFiles.length) {
          return NextResponse.json(
            { error: "Service evidence is required before approval." },
            { status: 422 }
          );
        }

        if (row.fields["Credit Type"] === "Application") {
          const award = body.hours == null
            ? row.requestedHours ?? 1
            : Number(body.hours);

          if (!Number.isFinite(award) || award < 0 || award > 1) {
            return NextResponse.json(
              { error: "Application credit cannot exceed one hour." },
              { status: 422 }
            );
          }
        }

        if (row.workType === "Photo Proof" && !row.proofFiles.length) {
          return NextResponse.json({ error: "Proof pictures are required for this activity." }, { status: 422 });
        }
        if (row.workReference?.startsWith("Bridge:") && row.linkedActivity?.type === "Submission" && row.linkedActivity.platform === "Bridge") {
          const evidenceError = submissionValidationError(row.linkedActivity.submissionTarget ?? null, row.linkedActivity.submissionFormat ?? null, row.submissions);
          if (!row.ownershipAgreement || evidenceError) return NextResponse.json({ error: evidenceError || "The ownership agreement is required" }, { status: 422 });
        }
        if (row.workReference?.startsWith("Bridge:") && row.platform === "Oppia" && !row.proofUrl && !row.submissions.some((submission) => submission.files.length)) {
          return NextResponse.json({ error: "Certificate evidence is required" }, { status: 422 });
        }
        await runApprove(row, {
          reviewRating: body.choice?.trim() || undefined,
          reviewNote: body.note?.trim() || undefined,
          reviewerId: reviewer.personId ?? undefined,
          hours: parseHoursOverride(body.hours),
        });
        tell = () => tellWork(row, "Approved", body.note, reviewer.personId);
        return NextResponse.json({ ok: true });
      }

      if (action === "reject") {
        const rejectionReason =
          body.choice?.trim() || body.reason?.trim() || undefined;
        await runReject(row, {
          rejectionReason,
          reviewNote: body.note?.trim() || undefined,
          reviewerId: reviewer.personId ?? undefined,
        });
        tell = () => tellWork(row, "Rejected", [rejectionReason, body.note?.trim()].filter(Boolean).join(": "), reviewer.personId);
        return NextResponse.json({ ok: true });
      }

      return NextResponse.json({ error: "Unknown action" }, { status: 400 });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      console.error("[hours/review] handler error:", message);
      console.error(
        "[hours/review] handler error detail:",
        JSON.stringify(error, Object.getOwnPropertyNames(error as object), 2)
      );
      return NextResponse.json({ error: "Unable to review this hours request" }, { status: 500 });
    }
  });
  await (tell as (() => Promise<void>) | null)?.();
  return response;
}

/** Work sent in from an ongoing role shows the decision too. If this fails, the volunteer's next visit picks it up. */
async function tellWork(row: HoursRequest, status: string, note: string | undefined, reviewerId: string | null | undefined) {
  if (!row.workReference?.startsWith("BridgeWork:")) return;
  await hoursDecided(row.id, status, note?.trim() || null, { id: reviewerId ?? null, name: "A director" }).catch((error) => console.error("[hours/review] work status:", error));
}

async function resolveVolunteerEmail(row: HoursRequest): Promise<{
  email: string | null;
  firstName: string;
}> {
  const firstName = row.firstName || row.personName.split(" ")[0] || "";
  const personId = row.personIds[0];
  if (!personId) return { email: null, firstName };

  const person = await getPersonById(personId);
  return {
    email: person?.fields.Email?.trim() || null,
    firstName: person?.firstName || firstName,
  };
}

async function refreshAfterReview() {
  try {
    await refreshHoursCache();
  } catch (error) {
    // The Hours update is already durable. Let a later read retry this refresh.
    console.error("[hours/review] Post-review cache refresh failed:", error);
  }
}

async function runApprove(row: HoursRequest, meta: ReviewUpdateMeta) {
  await updateHoursStatus(row.id, "Approved", meta);

  try {
    const { email, firstName } = await resolveVolunteerEmail(row);
    if (email) {
      await sendHoursApprovedEmail(
        email,
        firstName,
        row.linkedActivity?.name || row.description || row.activityName,
        bridgeHoursUrl()
      );
    }
  } catch (error) {
    // Contact lookup/delivery cannot undo an already-saved review.
    console.error("[hours/review] Approval notification failed:", error);
  }
  await refreshAfterReview();
}

async function runReject(row: HoursRequest, meta: ReviewUpdateMeta) {
  await updateHoursStatus(row.id, "Rejected", meta);

  const emailReason =
    [meta.rejectionReason, meta.reviewNote].filter(Boolean).join(": ") ||
    DEFAULT_REJECT_REASON;
  try {
    const { email, firstName } = await resolveVolunteerEmail(row);
    if (email) {
      await sendHoursRejectedEmail(
        email,
        firstName,
        row.linkedActivity?.name || row.description || row.activityName,
        emailReason,
        bridgeHoursUrl()
      );
    }
  } catch (error) {
    console.error("[hours/review] Rejection notification failed:", error);
  }
  await refreshAfterReview();
}
