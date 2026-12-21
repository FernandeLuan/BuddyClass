import assert from "node:assert/strict";
import test from "node:test";
import { installChunkLoadRecovery, isChunkLoadError } from "../src/lib/chunkLoadRecovery.ts";

function createWindowMock() {
  const listeners = new Map<string, EventListener>();
  const values = new Map<string, string>();
  let reloadCount = 0;

  const storage = {
    getItem(key: string) {
      return values.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      values.set(key, value);
    },
  } as Storage;

  const target = {
    addEventListener(type: string, listener: EventListener) {
      listeners.set(type, listener);
    },
    sessionStorage: storage,
    location: {
      reload() {
        reloadCount += 1;
      },
    },
  } as unknown as Window;

  return {
    target,
    emit(type: string, property: string, value: unknown) {
      const event = new Event(type, { cancelable: true });
      Object.defineProperty(event, property, { value });
      listeners.get(type)?.(event);
      return event;
    },
    get reloadCount() {
      return reloadCount;
    },
  };
}

test("recognizes browser messages caused by failed dynamic imports", () => {
  assert.equal(isChunkLoadError(new TypeError("Failed to fetch dynamically imported module")), true);
  assert.equal(isChunkLoadError(new Error("Importing a module script failed")), true);
  assert.equal(isChunkLoadError(Object.assign(new Error("request failed"), { name: "ChunkLoadError" })), true);
  assert.equal(isChunkLoadError(new Error("Supabase request failed")), false);
});

test("reloads once for a Vite preload failure and prevents a reload loop", () => {
  const mock = createWindowMock();
  installChunkLoadRecovery(mock.target);

  const firstEvent = mock.emit("vite:preloadError", "payload", new Error("module unavailable"));
  assert.equal(mock.reloadCount, 1);
  assert.equal(firstEvent.defaultPrevented, true);

  const secondEvent = mock.emit("vite:preloadError", "payload", new Error("module still unavailable"));
  assert.equal(mock.reloadCount, 1);
  assert.equal(secondEvent.defaultPrevented, false);
});

test("ignores unrelated unhandled promise rejections", () => {
  const mock = createWindowMock();
  installChunkLoadRecovery(mock.target);

  const event = mock.emit("unhandledrejection", "reason", new Error("Supabase request failed"));
  assert.equal(mock.reloadCount, 0);
  assert.equal(event.defaultPrevented, false);
});
