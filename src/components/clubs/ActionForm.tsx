"use client";
import { useActionState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Button, Notice, cn, type ButtonProps } from "@omelora/sunrise";
import type { FormState } from "@/lib/clubs/form";

/** A form that saves on the server and shows what happened in place. */
export function ActionForm({ action, children, className, confirm }: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  children: ReactNode;
  className?: string;
  /** Ask first. For things that can't be undone. */
  confirm?: string;
}) {
  const [state, run] = useActionState(action, null);
  return (
    <form action={run} className={cn("flex flex-col gap-5", className)} onSubmit={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault(); }}>
      {children}
      {state?.error ? <Notice tone="error">{state.error}</Notice> : state?.ok ? <Notice tone="success">{state.ok}</Notice> : null}
    </form>
  );
}

export function SubmitButton({ children, pending = "Saving…", ...props }: Omit<ButtonProps, "type"> & { pending?: string }) {
  const status = useFormStatus();
  return <Button type="submit" {...props} disabled={props.disabled || status.pending}>{status.pending ? pending : children}</Button>;
}
