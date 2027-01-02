"use client";
import { useActionState } from "react";
import { Choices, Field, FormAlert, FormSection, SubmitArea } from "@omelora/sunrise/forms";
import type { FormState } from "@/lib/clubs/form";
import { allow } from "./actions";

export function PermissionForm({ token, version }: { token: string; version: number }) {
  const [state, run, busy] = useActionState<FormState, FormData>(allow, null);
  return (
    <form action={run}>
      <input type="hidden" name="token" value={token} /><input type="hidden" name="version" value={version} />
      <FormSection heading="Your permission">
        <Field label="Your full name" required description="We keep this privately as a record of your permission.">{(p) => <input {...p} name="name" autoComplete="name" required maxLength={120} />}</Field>
        <Choices label="Your agreement" required multiple name="agree" options={[{ value: "yes", label: "I'm this volunteer's parent or legal guardian, and I give permission to publish this work under CC BY 4.0." }]} />
      </FormSection>
      {state?.error ? <FormAlert>{state.error}</FormAlert> : null}
      <SubmitArea label="Give permission" busyLabel="Saving…" busy={busy} caption="If you don't want it published, you can close this page. Your child still keeps their service hours." />
    </form>
  );
}
