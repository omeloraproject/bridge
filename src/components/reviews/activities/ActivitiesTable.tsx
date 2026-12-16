import { Archive, CheckCircle, XCircle } from "lucide-react";
import { Button, DataCell, DataRow, DataTable, EmptyState, TableSkeleton } from "@omelora/sunrise";
import type { ReviewActivityStatus } from "@/lib/leader-types";
import { formatActivityDate } from "./activity";
import { ActivityStatus } from "./ActivityStatus";
import type { ReviewActivity } from "./types";

type ActivitiesTableProps = {
  loading: boolean;
  rows: ReviewActivity[];
  emptyStatus: ReviewActivityStatus;
  onOpen: (id: string) => void;
  onStatusChange: (id: string, status: ReviewActivityStatus) => void;
};

export function ActivitiesTable({ loading, rows, emptyStatus, onOpen, onStatusChange }: ActivitiesTableProps) {
  if (loading) {
    return <TableSkeleton />;
  }
  if (rows.length === 0) {
    return <EmptyState>No {emptyStatus.toLowerCase()} activities found.</EmptyState>;
  }

  return (
    <DataTable headers={["Activity", { label: "Track", hideBelow: "sm" }, { label: "Type", hideBelow: "md" }, "Hours", { label: "Spots", hideBelow: "lg" }, { label: "Dates", hideBelow: "lg" }, "Status", "Actions"]}>
          {rows.map((activity) => (
            <DataRow key={activity.id}>
              <DataCell className="max-w-[220px] truncate font-medium">
                <button type="button" className="max-w-full truncate text-left hover:underline" onClick={() => onOpen(activity.id)}>{activity.activityName}</button>
              </DataCell>
              <DataCell hideBelow="sm" muted>{activity.track}</DataCell>
              <DataCell hideBelow="md" muted>{activity.type}</DataCell>
              <DataCell>{activity.hoursValue}</DataCell>
              <DataCell hideBelow="lg">{activity.spotsAvailable}</DataCell>
              <DataCell hideBelow="lg" muted className="whitespace-nowrap">{formatActivityDate(activity.startDate)} – {formatActivityDate(activity.endDate)}</DataCell>
              <DataCell><ActivityStatus status={activity.status} /></DataCell>
              <DataCell>
                {activity.status === "Submitted" ? (
                  <div className="flex items-center gap-2">
                    <Button type="button" variant="primary" size="sm" className="gap-1.5" onClick={() => onStatusChange(activity.id, "Active")}>
                      <CheckCircle className="h-4 w-4" /> Approve
                    </Button>
                    <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => onStatusChange(activity.id, "Closed")}>
                      <XCircle className="h-4 w-4" /> Reject
                    </Button>
                  </div>
                ) : activity.status === "Active" ? (
                  <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => onStatusChange(activity.id, "Closed")}>
                    <Archive className="h-4 w-4" /> Close
                  </Button>
                ) : (
                  <span className="text-sm text-muted-foreground">—</span>
                )}
              </DataCell>
            </DataRow>
          ))}
    </DataTable>
  );
}
