"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";

/**
 * A tab or filter kept in the address, so a link can open it and a refresh keeps it. The default leaves the address
 * alone. Never use it for what someone searched for, since that can be a person's name.
 */
export function useUrlState(key: string, fallback: string): [string, (value: string) => void] {
  const linked = useSearchParams().get(key) ?? fallback;
  // The address catches up a moment later, so the page keeps its own copy and only follows the address when a link changes it.
  const [seen, setSeen] = useState(linked), [value, setValue] = useState(linked);
  if (linked !== seen) { setSeen(linked); setValue(linked); }
  return [value, (next) => {
    setValue(next);
    const query = new URLSearchParams(window.location.search);
    if (next === fallback) query.delete(key); else query.set(key, next);
    window.history.replaceState(null, "", query.size ? `?${query}` : window.location.pathname);
  }];
}
