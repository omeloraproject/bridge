import { CheckCircle2, XCircle } from "lucide-react";
import { Button, DataCell, DataRow, DataTable, EmptyState, TableSkeleton } from "@omelora/sunrise";
import type { ReviewDecision } from "@/components/ReviewConfirmPanel";
import type { Application } from "@/lib/airtable";
import { ApplicationStatus } from "./ApplicationStatus";

type ApplicationsTableProps = {
  loading: boolean;
  rows: Application[];
  onOpen: (id: string, decision?: ReviewDecision) => void;
};

export function ApplicationsTable({ loading, rows, onOpen }: ApplicationsTableProps) {
  if (loading) {
    return <TableSkeleton />;
  }
  if (rows.length === 0) {
    return <EmptyState>No applications found.</EmptyState>;
  }

  return (
    <DataTable headers={["Name", { label: "Email", hideBelow: "sm" }, { label: "Track", hideBelow: "md" }, "Status", "Actions"]}>
          {rows.map((application) => (
            <DataRow key={application.id}>
              <DataCell className="whitespace-nowrap font-medium">
                <button type="button" className="text-left hover:underline" onClick={() => onOpen(application.id)}>
                  {application.name || "—"}
                </button>
              </DataCell>
              <DataCell hideBelow="sm" muted>{application.email || "—"}</DataCell>
              <DataCell hideBelow="md" muted>{application.track || "—"}</DataCell>
              <DataCell><ApplicationStatus status={application.status} /></DataCell>
              <DataCell>
                {application.status === "Submitted" ? (
                  <div className="flex items-center gap-2">
                    <Button type="button" variant="primary" size="sm" className="gap-1.5" onClick={() => onOpen(application.id, "approve")}>
                      <CheckCircle2 className="h-4 w-4" /> Approve
                    </Button>
                    <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => onOpen(application.id, "reject")}>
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
