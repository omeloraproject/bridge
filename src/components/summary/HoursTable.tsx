import { ClipboardList } from "lucide-react";
import { Card, CardContent, DataCell, DataRow, DataTable, StatusBadge } from "@omelora/sunrise";
import type { HoursRequest } from "@/lib/airtable";
import { formatDate } from "./format";

export function HoursTable({ loading, rows, hasRecords }: { loading: boolean; rows: HoursRequest[]; hasRecords: boolean }) {
  let content;
  if (loading) {
    content = <div className="space-y-3 p-4">{Array.from({ length: 4 }, (_, index) => <div key={index} className="h-12 animate-pulse rounded-md bg-muted" />)}</div>;
  } else if (rows.length === 0) {
    content = <div className="flex flex-col items-center justify-center gap-3 py-16 text-center"><div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted"><ClipboardList className="h-5 w-5 text-muted-foreground" /></div><p className="text-sm text-muted-foreground">{hasRecords ? "No hours match your search" : "No hours recorded yet"}</p></div>;
  } else {
    content = <DataTable plain headers={["Dates", "Activity", "Hours", "Status"]}>{rows.map((row) => <DataRow key={row.id}><DataCell className="whitespace-nowrap">{row.dateLabel || formatDate(row.date)}</DataCell><DataCell>{row.activityName}</DataCell><DataCell>{row.hoursRequested ?? "—"}</DataCell><DataCell><StatusBadge status={row.status} /></DataCell></DataRow>)}</DataTable>;
  }
  return <Card variant="outline" className="border !p-1.5 sm:!p-2"><CardContent className="p-0">{content}</CardContent></Card>;
}
