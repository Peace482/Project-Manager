// What is half written in any box, kept so that leaving the page (or closing
// the app) does not lose it. Saved in this browser only.

import { useCallback, useSyncExternalStore } from 'react';

const PREFIX = 'pm-draft:';
const cache = new Map<string, unknown>();
const listeners = new Set<() => void>();

export function readDraft<T>(key: string, initial: T): T {
  if (!cache.has(key)) {
    let value: unknown = initial;
    try {
      const saved = localStorage.getItem(PREFIX + key);
      if (saved !== null) value = JSON.parse(saved);
    } catch {
      // Unreadable or no storage: start empty.
    }
    cache.set(key, value);
  }
  return cache.get(key) as T;
}

/**
 * Changes a draft. It is written at once, so this also works after the page
 * that asked for it has gone, such as when a send finishes later.
 */
export function writeDraft<T>(
  key: string,
  initial: T,
  update: T | ((current: T) => T)
): void {
  const next =
    typeof update === 'function'
      ? (update as (current: T) => T)(readDraft(key, initial))
      : update;
  cache.set(key, next);
  try {
    if (JSON.stringify(next) === JSON.stringify(initial)) {
      localStorage.removeItem(PREFIX + key);
    } else {
      localStorage.setItem(PREFIX + key, JSON.stringify(next));
    }
  } catch {
    // Full or blocked storage: the draft still lasts until the app is closed.
  }
  listeners.forEach((listener) => listener());
}

/** For tests: forget what is in memory, as closing the app would. */
export function forgetCache(): void {
  cache.clear();
}

/** An empty list that is always the same one, for lists of files. */
export const NO_FILES: string[] = [];

/**
 * Like `useState`, but remembered under `key`. `initial` must be a constant.
 */
export function useDraft<T>(
  key: string,
  initial: T
): [T, (update: T | ((current: T) => T)) => void] {
  const value = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => readDraft(key, initial)
  );
  const set = useCallback(
    (update: T | ((current: T) => T)) => writeDraft(key, initial, update),
    [key, initial]
  );
  return [value, set];
}
