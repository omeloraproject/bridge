import { DashboardPage } from "@omelora/sunrise";

/** A page on its way: a title, a line under it, and a list, where the real ones will be. Fundraising tabs have only the list. */
export function Loading({ title = true }: { title?: boolean }) {
  return (
    <DashboardPage width="lg">
      <div role="status" aria-label="Loading" className="flex animate-pulse flex-col gap-10">
        {title ? <div className="flex flex-col gap-3"><div className="h-10 w-64 max-w-full rounded-lg bg-muted" /><div className="h-5 w-96 max-w-full rounded-md bg-muted" /></div> : null}
        <div className="flex flex-col gap-3">{[1, 2, 3, 4].map((n) => <div key={n} className="h-16 rounded-xl bg-muted" />)}</div>
      </div>
    </DashboardPage>
  );
}
