import { AlertTriangle, CheckCircle2, Paperclip, XCircle } from "lucide-react";
import { Button, DataCell, DataRow, DataTable, EmptyState, TableSkeleton } from "@omelora/sunrise";
import type { HoursRequest } from "@/lib/airtable";
import { HoursStatus } from "./HoursStatus";

function truncateUrl(value: string, max = 48): string {
  return value.length <= max ? value : `${value.slice(0, max)}…`;
}

type HoursTableProps = {
  loading: boolean;
  rows: HoursRequest[];
  onOpen: (id: string, decision?: "approve" | "reject") => void;
};

export function HoursTable({ loading, rows, onOpen }: HoursTableProps) {
  if (loading) {
    return <TableSkeleton />;
  }

  if (rows.length === 0) {
    return (
      <EmptyState>No hours requests found.</EmptyState>
    );
  }

  return (
    <DataTable headers={["Volunteer", { label: "Activity", hideBelow: "sm" }, "Hours", { label: "Date", hideBelow: "md" }, { label: "Track", hideBelow: "lg" }, "Status", "Actions"]}>
          {rows.map((row) => (
            <DataRow key={row.id}>
              <DataCell className="whitespace-nowrap font-medium">
                <button
                  type="button"
                  className="flex items-center gap-1.5 text-left hover:underline"
                  onClick={() => onOpen(row.id)}
                >
                  {row.personName || "—"}
                  {row.missingRequiredSubmission ? (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" aria-label="No submission provided" />
                  ) : row.submissions.length > 0 ? (
                    <Paperclip className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label={`${row.submissions.length} submission(s)`} />
                  ) : null}
                </button>
              </DataCell>
              <DataCell hideBelow="sm" muted className="max-w-[220px] truncate">
                {truncateUrl(row.activityName)}
              </DataCell>
              <DataCell>{row.hoursRequested ?? "—"}</DataCell>
              <DataCell hideBelow="md" muted className="whitespace-nowrap">{row.dateLabel || "—"}</DataCell>
              <DataCell hideBelow="lg" muted>{row.track || "—"}</DataCell>
              <DataCell><HoursStatus status={row.status} /></DataCell>
              <DataCell>
                {row.status === "Submitted" ? (
                  <div className="flex items-center gap-2">
                    <Button type="button" variant="primary" size="sm" className="gap-1.5" onClick={() => onOpen(row.id, "approve")}>
                      <CheckCircle2 className="h-4 w-4" /> Approve
                    </Button>
                    <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => onOpen(row.id, "reject")}>
                      <XCircle className="h-4 w-4" /> Reject
                    </Button>
                  </div>
                ) : (
                  <span className="text-sm text-muted-foreground">—</span>
                )}
              </DataCell>
            </DataRow>
          ))}
    </DataTable>
  );
}
