"use client";
import { useEffect } from "react";

const NAME = "omelora_roles";
/** Remembers which roles this browser has joined, so the website can say "Continue in Bridge". It holds role names only, never who someone is. */
export function JoinedRole({ slug }: { slug: string }) {
  useEffect(() => {
    const now = document.cookie.split("; ").find((c) => c.startsWith(`${NAME}=`))?.slice(NAME.length + 1).split(".").filter((s) => /^[a-z-]+$/.test(s)) ?? [];
    const site = location.hostname.endsWith("omelora.org") ? "; domain=.omelora.org; secure" : "";
    document.cookie = `${NAME}=${[...new Set([...now, slug])].join(".")}; path=/; max-age=${180 * 86400}; samesite=lax${site}`;
  }, [slug]);
  return null;
}
