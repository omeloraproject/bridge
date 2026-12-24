"use client";
import { Button, DashboardPage, PageTitle } from "@omelora/sunrise";

export default function ClubsError({ reset }: { reset: () => void }) {
  return (
    <DashboardPage width="sm">
      <div><PageTitle>We couldn&apos;t load this</PageTitle><p className="sr-lead mt-3">Your work is saved. This is usually over in a minute.</p></div>
      <div><Button size="lg" onClick={reset}>Try again</Button></div>
    </DashboardPage>
  );
}
