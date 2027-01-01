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
    for (let tries = 0; tries < 4; tries++) {
      // The same request as useSession's update(), which ignores a click made before the page has loaded its session.
      await getCsrfToken().then((csrfToken) => fetch("/api/auth/session", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ csrfToken, data: { view: to } }) })).catch(() => null);
      // Every session check saves the cookie again, so one that was already running can put the old view back. Ask once more to be sure it held.
      const now = await fetch("/api/auth/session").then((r) => r.json() as Promise<Session | null>).catch(() => null);
      if (now?.user && !!now.user.viewingFrom === (to === "volunteer")) return window.location.assign("/dashboard");
    }
    setState("failed");
  };
  return <><Button {...props} type="button" disabled={state === "busy"} onClick={() => void go()}>{state === "busy" ? "Switching…" : children}</Button>{state === "failed" ? <span role="alert" className="text-base text-[#8f1d1d]">We couldn&apos;t switch views. Please try again.</span> : null}</>;
}
