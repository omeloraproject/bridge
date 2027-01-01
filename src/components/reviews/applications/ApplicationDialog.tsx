import { CheckCircle2, XCircle } from "lucide-react";
import { Badge, Button, Select } from "@omelora/sunrise";
import { ReviewConfirmPanel, type ReviewDecision } from "@/components/ReviewConfirmPanel";
import type { Application } from "@/lib/airtable";
import { DetailField } from "../shared/DetailField";
import { ReviewDialog } from "../shared/ReviewDialog";
import { ApplicationStatus } from "./ApplicationStatus";

type ApplicationDialogProps = {
  application: Application;
  assignedTo?: string;
  /** Who it could be assigned to. Only the Executive Director gets this. */
  directors?: { id: string; name: string }[];
  /** With a Volunteer Director, one that's assigned can move to someone else but not to no one. */
  keepsSomeone: boolean;
  onAssign: (personId: string) => void;
  decision: ReviewDecision | null;
  replyOpen: boolean;
  reply: string;
  onDecisionChange: (decision: ReviewDecision | null) => void;
  onReplyOpenChange: (open: boolean) => void;
  onReplyChange: (reply: string) => void;
  onConfirm: (choice: string, note: string) => void;
  onClose: () => void;
};

const DATE_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : DATE_FORMAT.format(date);
}

export function ApplicationDialog({
  application,
  assignedTo,
  directors,
  keepsSomeone,
  onAssign,
  decision,
  replyOpen,
  reply,
  onDecisionChange,
  onReplyOpenChange,
  onReplyChange,
  onConfirm,
  onClose,
}: ApplicationDialogProps) {
  const footer = application.status !== "Submitted" ? null : decision ? (
    <ReviewConfirmPanel key={decision} decision={decision} recipient="applicant" noteHint="Only directors can see this." onCancel={() => onDecisionChange(null)} onConfirm={onConfirm} />
  ) : (
    <div className="grid grid-cols-2 gap-3 border-t border-border px-6 py-4">
      <Button type="button" variant="outline" size="lg" className="w-full gap-2" onClick={() => onDecisionChange("reject")}>
        <XCircle className="h-5 w-5" /> Reject
      </Button>
      <Button type="button" variant="primary" size="lg" className="w-full gap-2" onClick={() => onDecisionChange("approve")}>
        <CheckCircle2 className="h-5 w-5" /> Approve
      </Button>
    </div>
  );

  return (
    <ReviewDialog
      title={application.name || "Applicant"}
      badges={<><ApplicationStatus status={application.status} /><Badge variant="default">{application.role || "Volunteer"}</Badge></>}
      footer={footer}
      onClose={onClose}
    >
      <div className="flex flex-col gap-6">
        {application.status !== "Submitted" ? (
          <section className="grid gap-4 rounded-xl bg-muted p-4 sm:grid-cols-2">
            <DetailField label="Review Notes" value={application.fields["Review Notes"]?.trim().replace(" — ", "\n\n") || "None recorded"} />
            <DetailField label="Reviewed" value={formatDate(application.fields["Review Date"] ?? null)} />
          </section>
        ) : null}

        {application.interestStatement ? (
          <section>
            <p className="mb-1 text-sm text-muted-foreground">Interest Statement</p>
            <p className="whitespace-pre-line break-words text-base leading-relaxed text-foreground">{application.interestStatement}</p>
          </section>
        ) : null}

        {application.comments ? (
          <section>
            <p className="mb-1 text-sm text-muted-foreground">Comments</p>
            <p className="whitespace-pre-line break-words text-base leading-relaxed text-foreground">{application.comments}</p>
            <Button type="button" variant="outline" size="sm" className="mt-3 gap-2" onClick={() => onReplyOpenChange(!replyOpen)}>
              Reply to Comment
            </Button>
            {replyOpen ? (
              <div className="mt-3 space-y-2">
                <label htmlFor="application-reply" className="text-sm font-medium text-muted-foreground">Reply to applicant</label>
                <textarea id="application-reply" value={reply} onChange={(event) => onReplyChange(event.target.value)} placeholder="Type your reply..." rows={4} className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring" />
                <p className="text-sm text-muted-foreground">This will be sent to the applicant with your decision.</p>
              </div>
            ) : null}
          </section>
        ) : null}

        <div className="grid grid-cols-1 gap-4 border-t border-border pt-5 sm:grid-cols-2 lg:grid-cols-3">
          <div className="lg:col-span-2"><DetailField label="Email" value={application.email} /></div>
          <DetailField label="Submitted" value={formatDate(application.appliedOn)} />
          <DetailField label="Track" value={application.track} />
          {assignedTo && directors?.length && application.status === "Submitted" ? (
            <div className="order-last sm:col-span-2 lg:col-span-1"><Select label="Assigned to" id="assign-application" value={application.assigneeIds[0] ?? ""} onChange={(event) => onAssign(event.target.value)}>
              {keepsSomeone && application.assigneeIds.length ? null : <option value="">No one</option>}
              {application.assigneeIds[0] && !directors.some((d) => d.id === application.assigneeIds[0]) ? <option value={application.assigneeIds[0]}>{assignedTo}</option> : null}
              {directors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </Select></div>
          ) : assignedTo ? <DetailField label="Assigned to" value={assignedTo} /> : null}
          <div className="flex gap-6">
            <DetailField label="Birthday" value={formatDate(application.birthday)} />
            <DetailField label="Age" value={application.age} />
          </div>
          <DetailField label="School" value={application.school} />
          <DetailField label="State" value={application.state} />
          <DetailField label="Country" value={application.country} />
          <DetailField label="Languages" value={application.languages.join(", ") || null} />
          <DetailField label="Discovery" value={application.discovery} />
        </div>
      </div>
    </ReviewDialog>
  );
}
