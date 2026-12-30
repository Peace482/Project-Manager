import { beforeEach, describe, expect, it } from 'vitest';
import { forgetCache, readDraft, writeDraft } from './drafts';

const saved = new Map<string, string>();
beforeEach(() => {
  saved.clear();
  forgetCache();
  globalThis.localStorage = {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
    removeItem: (key: string) => void saved.delete(key),
  } as Storage;
});

describe('drafts', () => {
  it('are still there after the app is closed', () => {
    writeDraft('a', '', 'half a thought');
    writeDraft('a', '', (current) => `${current} and more`);
    forgetCache();
    expect(readDraft('a', '')).toBe('half a thought and more');
  });

  it('are removed once empty again', () => {
    writeDraft('a', '', 'x');
    writeDraft('a', '', '');
    expect(saved.size).toBe(0);
  });
});
