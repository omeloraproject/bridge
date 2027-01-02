"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Notice } from "@omelora/sunrise";

/** Makes the package, saves it to this computer, and says plainly if it couldn't. */
export function DownloadBatch({ id, again }: { id: string; again: boolean }) {
  const router = useRouter(), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const get = async () => {
    setBusy(true); setError("");
    try {
      const r = await fetch(`/api/review-resources/batches/${id}`, { method: "POST" });
      if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? "We couldn't make the package. Please try again in a moment.");
      const url = URL.createObjectURL(await r.blob()), a = Object.assign(document.createElement("a"), { href: url, download: /filename="([^"]+)"/.exec(r.headers.get("content-disposition") ?? "")?.[1] ?? "batch.zip" });
      a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000); router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "We couldn't make the package."); }
    setBusy(false);
  };
  return <><Button className="self-start" onClick={get} disabled={busy}>{busy ? "Making the package…" : again ? "Download again" : "Download package"}</Button>{error ? <Notice tone="error">{error}</Notice> : null}</>;
}
