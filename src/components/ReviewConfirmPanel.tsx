"use client";

import { useState } from "react";
import { Button } from "@omelora/sunrise";

export const APPROVE_RATINGS = [
  "Great",
  "Good",
  "Adequate",
  "Needs Follow-up",
] as const;

/** Reject reasons for volunteer applications. */
export const REJECT_REASONS = [
  "Age Requirement Not Met",
  "Interest Statement Insufficient",
  "Incomplete Application",
  "Suspicious / Inconsistent Submission",
  "Other",
] as const;

/** Reject reasons for hours requests. */
export const HOURS_REJECT_REASONS = [
  "Insufficient Proof",
  "Hours Don't Match Activity",
  "Activity Not Completed",
  "No Activity Listed",
  "Duplicate Submission",
  "Other",
] as const;

export type ApproveRating = (typeof APPROVE_RATINGS)[number];
export type RejectReason = (typeof REJECT_REASONS)[number];

export type ReviewDecision = "approve" | "reject";

type ReviewConfirmPanelProps = {
  decision: ReviewDecision;
  /** Who gets the email, such as "applicant". */
  recipient: string;
  /** Who can read the note. */
  noteHint: string;
  onCancel: () => void;
  onConfirm: (choice: string, note: string) => void;
  /** Defaults to the application reasons; hours pass their own set. */
  rejectOptions?: readonly string[];
  approveOptions?: readonly string[];
};

/** The last step of a review. Picking an option doesn't send anything until it's confirmed, because an email goes out. */
export function ReviewConfirmPanel({
  decision,
  recipient,
  noteHint,
  onCancel,
  onConfirm,
  rejectOptions = REJECT_REASONS,
  approveOptions = APPROVE_RATINGS,
}: ReviewConfirmPanelProps) {
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState("");

  const isApprove = decision === "approve";

  return (
    <form
      className="flex flex-col gap-4 border-t border-border px-6 py-4"
      onSubmit={(event) => {
        event.preventDefault();
        onConfirm(String(new FormData(event.currentTarget).get("choice")), note.trim());
      }}
    >
      <fieldset>
        <legend className="mb-2 text-sm font-semibold text-foreground">{isApprove ? "Rating" : "Reason"}</legend>
        <div className="flex flex-wrap gap-2">
          {(isApprove ? approveOptions : rejectOptions).map((option) => (
            <label key={option} className="relative flex min-h-10 cursor-pointer items-center rounded-full border border-border bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted has-checked:border-foreground has-checked:bg-muted has-focus-visible:ring-2 has-focus-visible:ring-ring">
              <input type="radio" name="choice" value={option} required className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
              {option}
            </label>
          ))}
        </div>
      </fieldset>

      {noteOpen ? (
        <div>
          <label htmlFor="review-note" className="block text-sm font-semibold text-foreground">Note (optional)</label>
          <p id="review-note-hint" className="mb-2 text-sm text-muted-foreground">{noteHint}</p>
          <textarea
            id="review-note"
            aria-describedby="review-note-hint"
            autoFocus
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      ) : (
        <button type="button" className="w-fit text-sm font-medium text-link hover:underline" onClick={() => setNoteOpen(true)}>Add a note</button>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">We&apos;ll email the {recipient} your decision.</p>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          <Button type="button" variant="outline" size="sm" onClick={onCancel}>Cancel</Button>
          <Button type="submit" size="sm">{isApprove ? "Confirm approval" : "Confirm rejection"}</Button>
        </div>
      </div>
    </form>
  );
}
