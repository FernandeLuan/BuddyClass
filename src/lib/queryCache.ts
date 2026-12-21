import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";

type QuerySnapshot<T> = {
  data: T | undefined;
  hasData: boolean;
  error: unknown;
  isFetching: boolean;
};

type CacheEntry<T> = {
  snapshot: QuerySnapshot<T>;
  updatedAt: number;
  invalidationVersion: number;
  isFetching: boolean;
  promise: Promise<T> | null;
  refetchAfterFlight: boolean;
  fetcher?: () => Promise<T>;
  staleTimeMs: number;
  listeners: Set<() => void>;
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
      snapshot: { data: undefined, hasData: false, error: undefined, isFetching: false },
      updatedAt: 0,
      invalidationVersion: 0,
      isFetching: false,
      promise: null,
      refetchAfterFlight: false,
      staleTimeMs: 0,
      listeners: new Set(),
    };
    entries.set(key, entry as CacheEntry<unknown>);
  }
  return entry;
}

function publish<T>(entry: CacheEntry<T>): void {
  entry.snapshot = {
    ...entry.snapshot,
    isFetching: entry.isFetching,
  };
  for (const listener of [...entry.listeners]) listener();
}

async function execute<T>(entry: CacheEntry<T>, force = false): Promise<T> {
  if (entry.promise) {
    if (force) {
      entry.invalidationVersion += 1;
      entry.updatedAt = 0;
      entry.refetchAfterFlight = true;
      publish(entry);
    }
    return entry.promise;
  }

  const isFresh =
    entry.snapshot.hasData &&
    Date.now() - entry.updatedAt < entry.staleTimeMs;

  if (!force && isFresh) return entry.snapshot.data as T;
  if (!entry.fetcher) throw new Error("A consulta não possui uma função de carregamento.");

  const versionAtStart = entry.invalidationVersion;
  const fetcher = entry.fetcher;
  entry.isFetching = true;
  entry.snapshot = { ...entry.snapshot, error: undefined, isFetching: true };

  const request = Promise.resolve()
    .then(fetcher)
    .then((data) => {
      // A response started before an invalidation must not replace newer data.
      if (versionAtStart === entry.invalidationVersion) {
        entry.snapshot = { data, hasData: true, error: undefined, isFetching: true };
        entry.updatedAt = Date.now();
      }
      return data;
    })
    .catch((error: unknown) => {
      if (versionAtStart === entry.invalidationVersion) {
        entry.snapshot = { ...entry.snapshot, error, isFetching: true };
      }
      throw error;
    })
    .finally(() => {
      entry.isFetching = false;
      entry.promise = null;

      const needsRefresh =
        entry.refetchAfterFlight ||
        versionAtStart !== entry.invalidationVersion;
      entry.refetchAfterFlight = false;
      publish(entry);

      if (needsRefresh && entry.listeners.size > 0 && entry.fetcher) {
        void execute(entry, true).catch(() => undefined);
      }
    });

  entry.promise = request;
  publish(entry);
  return request;
}

/**
 * Shared per-account in-memory cache. Cached values remain visible during
 * background refreshes; in-flight responses invalidated by mutations are discarded.
 */
export function useCachedQuery<T>(
  key: string,
  fetcher: () => Promise<T>,
  staleTimeMs = 60_000,
  enabled = true,
): CachedQueryResult<T> {
  const keyForUser = scopedKey(key);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const subscribe = useCallback((listener: () => void) => {
    const entry = getEntry<T>(keyForUser);
    entry.listeners.add(listener);
    return () => entry.listeners.delete(listener);
  }, [keyForUser]);

  const getSnapshot = useCallback(
    () => getEntry<T>(keyForUser).snapshot,
    [keyForUser],
  );
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    if (!enabled) return;
    const entry = getEntry<T>(keyForUser);
    entry.fetcher = () => fetcherRef.current();
    entry.staleTimeMs = staleTimeMs;
    void execute(entry).catch(() => undefined);
  }, [keyForUser, staleTimeMs, enabled]);

  const refetch = useCallback(() => {
    const entry = getEntry<T>(keyForUser);
    entry.fetcher = () => fetcherRef.current();
    entry.staleTimeMs = staleTimeMs;
    return execute(entry, true);
  }, [keyForUser, staleTimeMs]);

  return {
    data: snapshot.data,
    isLoading: enabled && !snapshot.hasData && !snapshot.error,
    isFetching: snapshot.isFetching,
    error: snapshot.error,
    refetch,
  };
}

/** Seed a successful prefetched result so the first screen render can use it immediately. */
export function setCachedQueryData<T>(
  key: string,
  data: T,
  staleTimeMs = 60_000,
): void {
  const entry = getEntry<T>(scopedKey(key));
  entry.snapshot = { data, hasData: true, error: undefined, isFetching: false };
  entry.updatedAt = Date.now();
  entry.invalidationVersion += 1;
  entry.isFetching = false;
  entry.promise = null;
  entry.refetchAfterFlight = false;
  entry.staleTimeMs = staleTimeMs;
  publish(entry);
}

/** Invalidate an exact key or all cached keys beginning with a prefix. */
export function invalidateCachedQueries(keyPrefix: string): void {
  const prefix = scopedKey(keyPrefix);

  for (const [key, rawEntry] of entries) {
    if (!key.startsWith(prefix)) continue;
    const entry = rawEntry as CacheEntry<unknown>;
    entry.invalidationVersion += 1;
    entry.updatedAt = 0;

    if (entry.promise) {
      entry.refetchAfterFlight = true;
      publish(entry);
      continue;
    }

    publish(entry);
    if (entry.listeners.size > 0 && entry.fetcher) {
      void execute(entry, true).catch(() => undefined);
    }
  }
}

/** Isolate cached records between authenticated accounts. */
export function setQueryCacheScope(userId: string | null): void {
  const nextScope = userId ?? "anonymous";
  if (nextScope === cacheScope) return;
  entries.clear();
  cacheScope = nextScope;
}
