import "@omelora/sunrise/forms.css";
import type { ReactNode } from "react";

/** Sunrise's form page: one card over the orange background, the same as every other form. */
export default function PermissionLayout({ children }: { children: ReactNode }) {
  return <div><style>{"body{background:var(--sr-form-page-background)}"}</style>{children}</div>;
}
