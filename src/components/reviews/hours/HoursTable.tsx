import { AlertTriangle, Paperclip } from "lucide-react";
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
    <DataTable headers={["Volunteer", { label: "Activity", hideBelow: "sm" }, "Hours", { label: "Date", hideBelow: "md" }, { label: "Track", hideBelow: "lg" }, { label: "Status", hideBelow: "md" as const }, "Actions"]}>
          {rows.map((row) => (
            <DataRow key={row.id} onOpen={() => onOpen(row.id)}>
              <DataCell className="align-middle! font-medium sm:whitespace-nowrap">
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
              <DataCell hideBelow="sm" muted className="align-middle! max-w-[220px] truncate">
                {truncateUrl(row.activityName)}
              </DataCell>
              <DataCell className="align-middle!">{row.hoursRequested ?? "—"}</DataCell>
              <DataCell hideBelow="md" muted className="align-middle! whitespace-nowrap">{row.dateLabel || "—"}</DataCell>
              <DataCell hideBelow="lg" muted className="align-middle!">{row.track || "—"}</DataCell>
              <DataCell hideBelow="md" className="align-middle!"><HoursStatus status={row.status} /></DataCell>
              <DataCell className="align-middle!">
                {row.status === "Submitted" ? (
                  <div className="-ml-1 flex items-center gap-1 sm:ml-0 sm:gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => onOpen(row.id, "approve")}>
                      Approve
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => onOpen(row.id, "reject")}>
                      Reject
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
