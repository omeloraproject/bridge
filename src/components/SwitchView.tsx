"use client";
import { useState } from "react";
import type { Session } from "next-auth";
import { getCsrfToken } from "next-auth/react";
import { Button, type ButtonProps } from "@omelora/sunrise";

/** Move between your director account and your own volunteer account. The whole page reloads, so nothing carries over. */
export function SwitchView({ to, children, ...props }: Omit<ButtonProps, "onClick" | "type"> & { to: "volunteer" | "director" }) {
  const [state, setState] = useState<"" | "busy" | "failed">("");
  const go = async () => {
    setState("busy");
    // The same request as useSession's update(), which ignores a click made before the page has loaded its session.
    const next = await getCsrfToken().then((csrfToken) => fetch("/api/auth/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ csrfToken, data: { view: to } }) })).then((r) => r.json() as Promise<Session | null>).catch(() => null);
    if (next?.user && !!next.user.viewingFrom === (to === "volunteer")) window.location.assign("/dashboard"); else setState("failed");
  };
  return <><Button {...props} type="button" disabled={state === "busy"} onClick={() => void go()}>{state === "busy" ? "Switching…" : children}</Button>{state === "failed" ? <span role="alert" className="text-base text-[#8f1d1d]">That didn&apos;t work. Try again.</span> : null}</>;
}
