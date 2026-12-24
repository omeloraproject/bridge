import { DashboardPage } from "@omelora/sunrise";

export default function Loading() {
  return (
    <DashboardPage width="lg">
      <div role="status" aria-label="Loading" className="flex animate-pulse flex-col gap-8">
        <div className="h-10 w-64 rounded-lg bg-muted" /><div className="h-36 rounded-2xl bg-muted" /><div className="h-52 rounded-2xl bg-muted" />
      </div>
    </DashboardPage>
  );
}
