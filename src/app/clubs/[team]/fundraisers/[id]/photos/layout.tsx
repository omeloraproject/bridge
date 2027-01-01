import "@omelora/sunrise/forms.css";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

/** Sunrise's form page, the same as registration. It sits outside (app) so it has no sidebar. */
export default function PhotosLayout({ children }: { children: ReactNode }) {
  if (process.env.CLUBS_ENABLED !== "1") notFound();
  return <div><style>{"body{background:var(--sr-form-page-background)}"}</style>{children}</div>;
}
