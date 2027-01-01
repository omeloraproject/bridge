"use client";
import { Button, DashboardPage, PageTitle } from "@omelora/sunrise";

export default function PageError({ retry }: { retry: () => void }) {
  return (
    <DashboardPage width="sm">
      <div><PageTitle>We couldn&apos;t load this page</PageTitle><p className="sr-lead mt-3">Anything you&apos;ve already saved is safe. Please try again in a moment.</p></div>
      <div><Button size="lg" onClick={() => retry()}>Try again</Button></div>
    </DashboardPage>
  );
}
