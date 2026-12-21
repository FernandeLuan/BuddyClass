const RECOVERY_STORAGE_KEY = "buddy-class:chunk-load-recovery-at";
const RECOVERY_COOLDOWN_MS = 60_000;

type VitePreloadErrorEvent = Event & {
  payload?: unknown;
};

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return "";
}

/** Identifies common browser/Vite failures caused by a missing or stale JS chunk. */
export function isChunkLoadError(error: unknown): boolean {
  if (error instanceof Error && error.name === "ChunkLoadError") return true;

  return /failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed|failed to load module script|loading chunk .+ failed|unable to preload css/i.test(
    errorMessage(error),
  );
}

/**
 * Reloads once after a Vite preload failure or a recognized dynamic-import failure.
 * sessionStorage survives the reload and prevents an endless reload loop.
 */
export function installChunkLoadRecovery(target: Window = window): void {
  const recover = (event: Event, error: unknown) => {
    const isVitePreloadFailure = event.type === "vite:preloadError";
    if (!isVitePreloadFailure && !isChunkLoadError(error)) return;

    try {
      const now = Date.now();
      const previousAttempt = Number(target.sessionStorage.getItem(RECOVERY_STORAGE_KEY));

      if (
        Number.isFinite(previousAttempt)
        && previousAttempt > 0
        && now >= previousAttempt
        && now - previousAttempt < RECOVERY_COOLDOWN_MS
      ) {
        return;
      }

      target.sessionStorage.setItem(RECOVERY_STORAGE_KEY, String(now));
    } catch {
      // Without persistent storage a reload could repeat forever, so leave recovery to the error screen.
      return;
    }

    event.preventDefault();
    target.location.reload();
  };

  target.addEventListener("vite:preloadError", (event) => {
    const preloadEvent = event as VitePreloadErrorEvent;
    const customEvent = event as CustomEvent<unknown>;
    recover(event, preloadEvent.payload ?? customEvent.detail);
  });

  target.addEventListener("unhandledrejection", (event) => {
    recover(event, (event as PromiseRejectionEvent).reason);
  });
}
