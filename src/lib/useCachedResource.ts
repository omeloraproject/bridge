"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/**
 * Browser-side resource cache that survives client-side navigation, so a page someone has
 * already seen opens at once. A full browser reload clears it.
 */
type Entry = {
  data: unknown;
  at: number;
  /** Goes up with every change made here, so an older answer from the server can't undo it. */
  version: number;
};
const store = new Map<string, Entry>();
const loads = new Map<string, Promise<unknown>>();
const listeners = new Set<() => void>();
let saving = 0;
/** Something was saved here since Home last checked. */
let changed = false;
/** True once after each change, so Home knows to ask the server for new counts. */
export function takeChanged() { const was = changed; changed = false; return was; }
const saves = new Set<() => void>();
/** Runs after each save, for a page that opened while one was still on its way. */
export function onSaved(listener: () => void) { saves.add(listener); return () => { saves.delete(listener); }; }

/** How old a copy can be before opening its page checks for a newer one. */
const FRESH_MS = 15_000;

function put(key: string, data: unknown) {
  store.set(key, { data, at: Date.now(), version: (store.get(key)?.version ?? 0) + 1 });
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** One request per key at a time. A page opened while its data is loading ahead waits for that. */
function load<T>(key: string, fetcher: () => Promise<T>): Promise<T> {
  const running = loads.get(key);
  if (running) return running as Promise<T>;
  const request = fetcher().finally(() => { if (loads.get(key) === request) loads.delete(key); });
  loads.set(key, request);
  return request;
}

export function getCachedResource<T>(key: string): T | undefined {
  return store.get(key)?.data as T | undefined;
}

export function clearResourceCache(key?: string) {
  // Also forget a load that's on its way, since it may have started before the change.
  if (key) { store.delete(key); loads.delete(key); }
  else { store.clear(); loads.clear(); }
}

/** Change a cached copy, if there is one. */
export function updateResource<T>(key: string, change: (data: T) => T) {
  const entry = store.get(key);
  if (entry) put(key, change(entry.data as T));
}

/** While something is being saved, a background check could bring back the old version. This holds them off. */
export function whileSaving<T>(request: Promise<T>): Promise<T> {
  saving += 1;
  return request.finally(() => { saving -= 1; changed = true; saves.forEach((listener) => listener()); });
}

/** Load something before its page is opened. Failing is fine: the page loads it as usual. */
export async function prefetchResource<T>(key: string, fetcher: () => Promise<T>) {
  if (store.has(key)) return;
  try {
    const data = await load(key, fetcher);
    if (!store.has(key)) put(key, data);
  } catch {}
}

type Options<T> = {
  /** Skip fetching until true (e.g. while the session is still loading). */
  enabled?: boolean;
  /** When the page opens with an older copy, show it and quietly check for a newer one. */
  background?: boolean;
  onError?: (error: unknown) => void;
  /** Called after a successful fetch — e.g. to reset paging. */
  onSuccess?: (data: T) => void;
};

export function useCachedResource<T>(
  key: string,
  fetcher: () => Promise<T>,
  options?: Options<T>
) {
  const enabled = options?.enabled ?? true;
  const background = options?.background ?? false;
  const data = useSyncExternalStore(subscribe, () => getCachedResource<T>(key), () => undefined);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Hold the latest callbacks without making them effect dependencies, so an
  // inline fetcher/handler doesn't retrigger the load on every render.
  const latest = useRef({ fetcher, options });
  useEffect(() => { latest.current = { fetcher, options }; });

  /** Update the cached copy, and every page showing it. */
  const setData = useCallback((updater: T | ((prev: T) => T)) => {
    put(key, typeof updater === "function" ? (updater as (p: T) => T)(getCachedResource<T>(key) as T) : updater);
  }, [key]);

  useEffect(() => {
    if (!enabled) return;
    const entry = store.get(key);
    let here = true;
    if (!entry) {
      load(key, latest.current.fetcher).then((next) => {
        if (!store.has(key)) put(key, next);
        if (here) latest.current.options?.onSuccess?.(next);
      }, (error) => {
        if (!here) return;
        setFailedKey(key);
        latest.current.options?.onError?.(error);
      });
    } else if (background && !saving && Date.now() - entry.at > FRESH_MS) {
      load(key, latest.current.fetcher).then((next) => {
        if (!saving && store.get(key)?.version === entry.version) put(key, next);
      }, () => { /* The copy on screen is still good. */ });
    }
    return () => { here = false; };
  }, [key, enabled, background]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      loads.delete(key);
      const next = await load(key, latest.current.fetcher);
      put(key, next);
      setFailedKey(null);
      latest.current.options?.onSuccess?.(next);
    } catch (error) {
      latest.current.options?.onError?.(error);
    } finally {
      setRefreshing(false);
    }
  }, [key]);

  return { data, setData, loading: enabled && data === undefined && failedKey !== key, refreshing, refresh };
}
