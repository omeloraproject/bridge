"use client";
import { FormIntro, FormPage, QuietButton } from "@omelora/sunrise/forms";

export default function FormError({ retry }: { retry: () => void }) {
  return (
    <FormPage title="We couldn't load this page" share={false}>
      <FormIntro><p>Any answers you&apos;ve entered are saved on this device. Please try again in a moment.</p></FormIntro>
      <div className="mt-6"><QuietButton onClick={() => retry()}>Try again</QuietButton></div>
    </FormPage>
  );
}
