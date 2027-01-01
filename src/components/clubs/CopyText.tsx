"use client";
import { useState } from "react";
import { Button } from "@omelora/sunrise";

/** Something to send, with a button that copies it. */
export function CopyText({ text, label, single = false }: { text: string; label?: string; single?: boolean }) {
  const [copied, setCopied] = useState<"yes" | "no" | null>(null);
  const copy = async () => { try { await navigator.clipboard.writeText(text); setCopied("yes"); } catch { setCopied("no"); } setTimeout(() => setCopied(null), 2500); };
  return (
    <div className={`flex gap-4 rounded-2xl bg-muted p-5 ${single ? "items-center justify-between" : "flex-col sm:flex-row sm:justify-between"}`}>
      <div className="min-w-0">{label ? <p className="mb-1.5 text-base font-medium">{label}</p> : null}<p className="whitespace-pre-line break-words text-base leading-relaxed text-foreground">{text}</p></div>
      <Button variant="outline" size="sm" className="shrink-0 self-start" aria-label={`Copy ${label ?? "link"}`} onClick={copy}><span aria-live="polite">{copied === "yes" ? "Copied" : copied === "no" ? "Select and copy the text" : "Copy"}</span></Button>
    </div>
  );
}
