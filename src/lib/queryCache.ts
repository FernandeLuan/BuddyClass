import { useCallback, useEffect, useRef, useState } from "react";

type CacheEntry<T> = {
  data: T | undefined;
  hasData: boolean;
  error: unknown;
  updatedAt: number;
  isFetching: boolean;
  promise: Promise<T> | null;
  fetcher?: () => Promise<T>;
  staleTimeMs: number;
  listeners: Set<() => void>;
};

type QuerySnapshot<T> = {
  data: T | undefined;
  hasData: boolean;
  error: unknown;
  isFetching: boolean;
};

export type CachedQueryResult<T> = {
  data: T | undefined;
  isLoading: boolean;
  isFetching: boolean;
  error: unknown;
  refetch: () => Promise<T>;
};

const entries = new Map<string, CacheEntry<unknown>>();
let cacheScope = "anonymous";

function scopedKey(key: string): string {
  return `${cacheScope}::${key}`;
}

function getEntry<T>(key: string): CacheEntry<T> {
  let entry = entries.get(key) as CacheEntry<T> | undefined;
  if (!entry) {
    entry = {
      data: undefined,
      hasData: false,
      error: undefined,
      updatedAt: 0,
      isFetching: false,
      promise: null,
      staleTimeMs: 0,
      listeners: new Set(),
    };
    entries.set(key, entry as CacheEntry<unknown>);
  }
  return entry;
}

function notify<T>(entry: CacheEntry<T>) {
  entry.listeners.forEach((listener) => listener());
}

function readSnapshot<T>(key: string): QuerySnapshot<T> {
  const entry = entries.get(key) as CacheEntry<T> | undefined;
  return entry
    ? { data: entry.data, hasData: entry.hasData, error: entry.error, isFetching: entry.isFetching }
    : { data: undefined, hasData: false, error: undefined, isFetching: false };
}

async function execute<T>(entry: CacheEntry<T>, force = false): Promise<T> {
  if (entry.promise) return entry.promise;

  const isFresh = entry.hasData && Date.now() - entry.updatedAt < entry.staleTimeMs;
  if (!force && isFresh) return entry.data as T;
  if (!entry.fetcher) throw new Error("A consulta não possui uma função de carregamento.");

  entry.isFetching = true;
  entry.error = undefined;
  notify(entry);

  const request = Promise.resolve()
    .then(() => entry.fetcher!())
    .then((data) => {
      entry.data = data;
      entry.hasData = true;
      entry.updatedAt = Date.now();
      entry.error = undefined;
      return data;
    })
    .catch((error: unknown) => {
      entry.error = error;
      throw error;
    })
    .finally(() => {
      entry.isFetching = false;
      entry.promise = null;
      notify(entry);
    });

  entry.promise = request;
  return request;
}

/**
 * Shared in-memory cache for data fetched from Supabase.
 * Cached values remain on screen while stale data refreshes in the background.
 */
export function useCachedQuery<T>(
  key: string,
  fetcher: () => Promise<T>,
  staleTimeMs = 60_000,
): CachedQueryResult<T> {
  const keyForUser = scopedKey(key);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const [snapshot, setSnapshot] = useState<QuerySnapshot<T>>(
    () => readSnapshot<T>(keyForUser),
  );

  useEffect(() => {
    let mounted = true;
    const entry = getEntry<T>(keyForUser);
    entry.fetcher = () => fetcherRef.current();
    entry.staleTimeMs = staleTimeMs;

    const update = () => {
      if (mounted) setSnapshot(readSnapshot<T>(keyForUser));
    };

    entry.listeners.add(update);
    update();
    void execute(entry).catch(() => undefined);

    return () => {
      mounted = false;
      entry.listeners.delete(update);
    };
  }, [keyForUser, staleTimeMs]);

  const refetch = useCallback(() => {
    const entry = getEntry<T>(keyForUser);
    entry.fetcher = () => fetcherRef.current();
    entry.staleTimeMs = staleTimeMs;
    return execute(entry, true);
  }, [keyForUser, staleTimeMs]);

  return {
    data: snapshot.data,
    isLoading: !snapshot.hasData && !snapshot.error,
    isFetching: snapshot.isFetching,
    error: snapshot.error,
    refetch,
  };
}

/** Invalidate exact keys or all keys with a prefix for the active account. */
export function invalidateCachedQueries(keyPrefix: string) {
  const prefix = scopedKey(keyPrefix);

  for (const [key, rawEntry] of entries) {
    if (!key.startsWith(prefix)) continue;
    const entry = rawEntry as CacheEntry<unknown>;
    entry.updatedAt = 0;
    notify(entry);

    if (entry.listeners.size > 0 && entry.fetcher) {
      void execute(entry, true).catch(() => undefined);
    }
  }
}

/** Keep cached data isolated between authenticated accounts. */
export function setQueryCacheScope(userId: string | null) {
  const nextScope = userId ?? "anonymous";
  if (nextScope === cacheScope) return;

  const previousEntries = [...entries.values()];
  entries.clear();
  cacheScope = nextScope;
  previousEntries.forEach((entry) => notify(entry));
}
