"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { buttonClasses } from "@omelora/sunrise";

const never = () => () => {};
/** Only for someone who came here to join an activity. Sign-in remembers which one, because this page's address can't. */
export function CreateAccount() {
  const next = useSyncExternalStore(never, () => { try { return sessionStorage.getItem("bridge:next") ?? ""; } catch { return ""; } }, () => "");
  return next.startsWith("/start/") ? <Link className={buttonClasses({ size: "lg" })} href={`/register?next=${encodeURIComponent(next)}`}>Create a volunteer account</Link> : null;
}
