import { Button, DataCell, DataRow, DataTable, EmptyState, TableSkeleton } from "@omelora/sunrise";
import type { ReviewActivityStatus } from "@/lib/leader-types";
import { activityDates, isOver } from "./activity";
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
    <DataTable headers={["Activity", { label: "Track", hideBelow: "sm" }, { label: "Type", hideBelow: "md" }, { label: "Hours", hideBelow: "sm" }, { label: "Spots", hideBelow: "lg" }, { label: "Dates", hideBelow: "lg" }, { label: "Status", hideBelow: "md" }, "Actions"]}>
          {rows.map((activity) => (
            <DataRow key={activity.id} onOpen={() => onOpen(activity.id)}>
              <DataCell className="align-middle! max-w-[220px] font-medium sm:truncate">
                <button type="button" className="max-w-full text-left hover:underline sm:truncate" onClick={() => onOpen(activity.id)}>{activity.activityName}</button>{isOver(activity) ? <span className="block font-normal text-[#8f1d1d] lg:hidden">Past its deadline</span> : null}
              </DataCell>
              <DataCell hideBelow="sm" muted className="align-middle!">{activity.track}</DataCell>
              <DataCell hideBelow="md" muted className="align-middle!">{activity.type}</DataCell>
              <DataCell hideBelow="sm" className="align-middle!">{activity.hoursValue || "—"}</DataCell>
              <DataCell hideBelow="lg" className="align-middle!">{activity.spotsAvailable}</DataCell>
              <DataCell hideBelow="lg" muted className="align-middle! whitespace-nowrap">{activityDates(activity)}{isOver(activity) ? <span className="block font-medium text-[#8f1d1d]">Past its deadline</span> : null}</DataCell>
              <DataCell hideBelow="md" className="align-middle!"><ActivityStatus status={activity.status} /></DataCell>
              <DataCell className="align-middle!">
                {activity.status === "Submitted" ? (
                  <div className="flex items-center gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => onStatusChange(activity.id, "Active")}>
                      Approve
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={() => onStatusChange(activity.id, "Closed")}>
                      Reject
                    </Button>
                  </div>
                ) : activity.status === "Active" ? (
                  <Button type="button" variant="outline" size="sm" onClick={() => onStatusChange(activity.id, "Closed")}>
                    Close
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
