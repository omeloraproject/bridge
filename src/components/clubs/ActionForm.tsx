"use client";
import { createContext, startTransition, useActionState, useContext, useRef, useState, type FormEvent, type ReactNode } from "react";
import { requestFormReset } from "react-dom";
import { Button, Notice, cn, useToast, type ButtonProps } from "@omelora/sunrise";
import { CopyText } from "@/components/clubs/CopyText";
import type { FormState } from "@/lib/clubs/form";

/** Which button is saving right now, by its value. Null when nothing is. */
const Saving = createContext<{ pressed: string } | null>(null);

/** A form that saves on the server and shows what happened in place. If something needs fixing, what was typed stays. */
export function ActionForm({ action, children, className, confirm }: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  children: ReactNode;
  className?: string;
  /** Ask first. For things that can't be undone. */
  confirm?: string;
}) {
  const form = useRef<HTMLFormElement>(null), { push } = useToast(), [pressed, setPressed] = useState("");
  const [state, run, saving] = useActionState<FormState, FormData>(async (last, data) => {
    const result = await action(last, data);
    if (result?.done) push(result.done);
    // The boxes go back to what's saved, which by now is what was typed. An error leaves them alone.
    if (!result?.error) startTransition(() => { if (form.current) requestFormReset(form.current); });
    return result;
  }, null);
  // Sent by hand, because React empties every box in a form it sends itself, even when the save didn't work.
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (saving || (confirm && !window.confirm(confirm))) return;
    const button = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const data = new FormData(e.currentTarget, button);
    setPressed(button?.value ?? "");
    startTransition(() => run(data));
  };
  return (
    <Saving.Provider value={saving ? { pressed } : null}>
      <form ref={form} action={run} aria-busy={saving} className={cn("flex flex-col gap-5", className)} onSubmit={submit}>
        {children}
        {state?.error ? <Notice tone="error">{state.error}</Notice> : state?.ok ? <Notice tone="success">{state.ok}</Notice> : null}
        {state?.copy ? <CopyText {...state.copy} /> : null}
      </form>
    </Saving.Provider>
  );
}

/** `pending` is what the button says while it saves. For something you can undo, use what it will say next, so the click takes effect at once. */
export function SubmitButton({ children, pending = "Saving…", ...props }: Omit<ButtonProps, "type"> & { pending?: string }) {
  const saving = useContext(Saving);
  return <Button type="submit" {...props} disabled={props.disabled || !!saving}>{saving && saving.pressed === String(props.value ?? "") ? pending : children}</Button>;
}
