import { Button, DataCell, DataRow, DataTable, EmptyState, TableSkeleton } from "@omelora/sunrise";
import type { ReviewDecision } from "@/components/ReviewConfirmPanel";
import type { Application } from "@/lib/airtable";
import { shortDate } from "@/lib/clubs/domain";
import { ApplicationStatus } from "./ApplicationStatus";

type ApplicationsTableProps = {
  loading: boolean;
  rows: Application[];
  /** On a list with more than one status in it. */
  showStatus: boolean;
  /** Who each application is assigned to. Leave it out to hide the column. */
  assignedTo?: (application: Application) => string;
  /** The selected applications. Leave it out when they can't be assigned. */
  picked?: string[];
  onPick: (ids: string[]) => void;
  onOpen: (id: string, decision?: ReviewDecision) => void;
};

export function ApplicationsTable({ loading, rows, showStatus, assignedTo, picked, onPick, onOpen }: ApplicationsTableProps) {
  if (loading) {
    return <TableSkeleton />;
  }
  if (rows.length === 0) {
    return <EmptyState>No applications found.</EmptyState>;
  }

  const open = rows.filter((application) => application.status === "Submitted").map((application) => application.id);
  const choosing = !!picked && open.length > 0, all = choosing && open.every((id) => picked.includes(id));
  const box = "h-4 w-4 cursor-pointer accent-foreground";

  return (
    <>
    {choosing ? <label className="mb-3 flex w-fit cursor-pointer items-center gap-2 text-base"><input type="checkbox" className={box} checked={all} onChange={() => onPick(all ? [] : open)} />Select all {open.length} on this page</label> : null}
    <DataTable headers={["Name", { label: "Email", hideBelow: "sm" }, { label: "Track", hideBelow: "md" }, { label: "Submitted", hideBelow: "md" as const }, ...(showStatus ? [{ label: "Status", hideBelow: "md" as const }] : []), ...(assignedTo ? [{ label: "Assigned to", hideBelow: "lg" as const }] : []), "Actions"]}>
          {rows.map((application) => (
            <DataRow key={application.id} onOpen={() => onOpen(application.id)}>
              <DataCell className="align-middle! font-medium sm:whitespace-nowrap">
                <span className="flex items-center gap-3">
                {choosing && application.status === "Submitted" ? <label className="-m-2 flex cursor-pointer p-2"><input type="checkbox" className={box} aria-label={`Select ${application.name}`} checked={picked.includes(application.id)} onChange={() => onPick(picked.includes(application.id) ? picked.filter((id) => id !== application.id) : [...picked, application.id])} /></label> : null}
                <button type="button" className="text-left hover:underline" onClick={() => onOpen(application.id)}>
                  {application.name || "—"}
                  <span className="block text-sm font-normal text-muted-foreground md:hidden">{shortDate(application.appliedOn)}</span>
                </button>
                </span>
              </DataCell>
              <DataCell hideBelow="sm" muted className="align-middle!">{application.email || "—"}</DataCell>
              <DataCell hideBelow="md" muted className="align-middle!">{application.track || "—"}</DataCell>
              <DataCell hideBelow="md" muted className="align-middle! whitespace-nowrap">{shortDate(application.appliedOn)}</DataCell>
              {showStatus ? <DataCell hideBelow="md" className="align-middle!"><ApplicationStatus status={application.status} /></DataCell> : null}
              {assignedTo ? <DataCell hideBelow="lg" muted className="align-middle!">{assignedTo(application)}</DataCell> : null}
              <DataCell className="align-middle!">
                {application.status === "Submitted" ? (
                  <div className="-ml-1 flex items-center gap-1 sm:ml-0 sm:gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => onOpen(application.id, "approve")}>
                      Approve
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => onOpen(application.id, "reject")}>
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
    </>
  );
}
