import { after, NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { recordAcceptance } from "@/lib/acceptance";
import {
  fetchApplicationById,
  updateApplicationOnboardingDetails,
  updateApplicationStatus,
  type Application,
  type ReviewUpdateMeta,
} from "@/lib/airtable";
import { currentDirector } from "@/lib/directorAuth";
import { canReviewApplication } from "@/lib/reviewAssignee";
import { volunteerDirectorsOrNone, withDirector } from "@/lib/volunteerDirector";
import {
  sendCommentReplyEmail,
  sendVolunteerAcceptanceEmail,
  sendVolunteerRejectionEmail,
} from "@/lib/email";

export const dynamic = "force-dynamic";

type ActionBody = {
  action: "approve" | "reject" | "reply";
  applicationId: string;
  replyText?: string;
  /** Approve rating or reject reason label. */
  choice?: string;
  note?: string;
  /**
   * Only sent by pages opened before this route finished approvals by itself. They ask in two requests:
   *   "status"   — set Status/Reviewer/Review Notes, then return.
   *   "followup" — create the Person/History records and send the email.
   */
  phase?: "status" | "followup";
};

/**
 * POST /api/applications/review
 * Answers as soon as the decision is saved. The volunteer's record and email follow here on the server, so closing the
 * page can't leave someone accepted without them.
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

  const { action, applicationId } = body;
  if (!action || !applicationId) {
    return NextResponse.json(
      { error: "Missing action or applicationId" },
      { status: 400 }
    );
  }

  try {
    const [reviewer, stored, volunteers] = await Promise.all([currentDirector({ fresh: true }), fetchApplicationById(applicationId), volunteerDirectorsOrNone()]);
    const [found] = stored ? withDirector([stored], volunteers) : [];
    if (!reviewer) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const app = found && canReviewApplication(found.assigneeIds, reviewer) ? found : null;
    if (!app) {
      return NextResponse.json(
        { error: "Application not found" },
        { status: 404 }
      );
    }

    if (action === "reply") {
      const replyText = body.replyText?.trim();
      if (!replyText) {
        return NextResponse.json(
          { error: "Missing replyText" },
          { status: 400 }
        );
      }
      if (!app.email || !app.comments) {
        return NextResponse.json(
          { error: "Application has no email or comments to reply to" },
          { status: 400 }
        );
      }
      await sendCommentReplyEmail(
        app.email,
        app.firstName,
        app.comments,
        replyText
      );
      return NextResponse.json({ ok: true });
    }

    if (action === "approve" || action === "reject") {
      const approving = action === "approve";
      const meta: ReviewUpdateMeta = {
        reviewRating: approving ? body.choice?.trim() || undefined : undefined,
        rejectionReason: approving ? undefined : body.choice?.trim() || undefined,
        reviewNote: body.note?.trim() || undefined,
        reviewerId: reviewer.personId ?? undefined,
        assigneeId: stored?.assigneeIds.length ? undefined : app.assigneeIds[0],
      };

      if (body.phase !== "followup") {
        // Someone else may have decided while this page was open. Deciding twice would email the applicant twice.
        if (app.status !== "Submitted") return NextResponse.json({ error: "This application has already been reviewed. Please refresh the page." }, { status: 409 });
        await writeDecisionStatus(app, approving ? "Accepted" : "Rejected", meta);
        if (body.phase === "status") return NextResponse.json({ ok: true });
      }

      const replyText = body.replyText?.trim() || undefined;
      after(() => (approving ? runApproveFollowup(app, replyText) : runRejectFollowup(app, replyText)));
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("[applications/review] handler error:", message);
    console.error(
      "[applications/review] handler error detail:",
      JSON.stringify(error, Object.getOwnPropertyNames(error as object), 2)
    );
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * Phase 1 — the decision itself. Kept deliberately small so the reviewer's
 * confirmation toast isn't held up behind mail and CRM writes.
 */
async function writeDecisionStatus(
  app: Application,
  status: "Accepted" | "Rejected",
  meta: ReviewUpdateMeta
) {
  console.log("[applications/review] writing status", {
    applicationId: app.id,
    status,
    email: app.email || null,
  });

  await updateApplicationStatus(app.id, status, meta);
  console.log(`[applications/review] Airtable status → ${status}`);
}

/** Record a background failure where only the dev team will see it. */
async function noteOnboardingFailure(app: Application, err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  try {
    const existing = app.fields["Onboarding Details"]?.trim();
    const note = `[${new Date().toISOString()}] ${message}`;
    const details = existing ? `${existing}\n${note}` : note;
    await updateApplicationOnboardingDetails(app.id, details);
    // A second failure adds to this note instead of replacing it.
    app.fields["Onboarding Details"] = details;
  } catch (writeErr) {
    console.error(
      "[applications/review] failed to record onboarding-details note:",
      writeErr
    );
  }
}

/**
 * Reply to the applicant's comment, when the reviewer wrote one alongside their
 * decision. Sent as its own email after the decision email.
 */
async function sendReplyIfProvided(app: Application, replyText?: string) {
  if (!replyText) return;

  if (!app.email || !app.comments) {
    console.warn(
      "[applications/review] comment reply skipped — application has no email or comments",
      { applicationId: app.id }
    );
    return;
  }

  try {
    await sendCommentReplyEmail(
      app.email,
      app.firstName,
      app.comments,
      replyText
    );
    console.log("[applications/review] comment reply sent →", app.email);
  } catch (err) {
    console.error("[applications/review] sendCommentReplyEmail FAILED:", err);
    await noteOnboardingFailure(app, `Comment reply email failed: ${err}`);
  }
}

/**
 * Phase 2 — Person/History, then the acceptance email and optional comment reply. Runs
 * after the status is already committed, so nothing here rethrows: a failure is
 * logged and written to the application's Onboarding Details rather than
 * surfaced to the reviewer.
 */
async function runApproveFollowup(app: Application, replyText?: string) {
  try {
    await recordAcceptance(app);
  } catch (err) {
    console.error(
      "[applications/review] Person/History after approve failed (the email is still sent):",
      err
    );
    await noteOnboardingFailure(app, `History/Person sync failed: ${err}`);
  }

  if (app.email) {
    console.log(
      "[applications/review] calling sendVolunteerAcceptanceEmail →",
      app.email
    );
    try {
      await sendVolunteerAcceptanceEmail(
        app.email,
        app.firstName,
        app.track || app.tracks.join(", ")
      );
    } catch (err) {
      console.error(
        "[applications/review] sendVolunteerAcceptanceEmail FAILED:",
        err
      );
      await noteOnboardingFailure(app, `Acceptance email failed: ${err}`);
    }
  } else {
    console.error(
      "[applications/review] SKIP sendVolunteerAcceptanceEmail — application has no email",
      { applicationId: app.id }
    );
  }

  await sendReplyIfProvided(app, replyText);
}

/**
 * Phase 2 for a rejection — the update email plus any comment reply. No
 * Person/History records are created for a rejected application.
 */
async function runRejectFollowup(app: Application, replyText?: string) {
  if (!app.email) {
    console.error(
      "[applications/review] SKIP sendVolunteerRejectionEmail — application has no email",
      { applicationId: app.id }
    );
    return;
  }

  console.log(
    "[applications/review] calling sendVolunteerRejectionEmail →",
    app.email
  );
  try {
    await sendVolunteerRejectionEmail(app.email, app.firstName);
  } catch (err) {
    console.error(
      "[applications/review] sendVolunteerRejectionEmail FAILED:",
      err
    );
    await noteOnboardingFailure(app, `Rejection email failed: ${err}`);
  }

  await sendReplyIfProvided(app, replyText);
}
