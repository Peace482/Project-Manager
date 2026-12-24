import { describe, expect, it } from 'vitest';
import { fileKind, shortName, splitAttached, withAttached } from './attached';

const path = 'pm/inbox/files/2026-12-24_10-00-00_1_cat.png';

describe('attached files', () => {
  it('keeps words and files apart, and puts them back together', () => {
    const body = withAttached('Look at this\n', [path]);
    expect(body).toBe(`Look at this\nAttached file: ${path}`);
    expect(splitAttached(body)).toEqual({
      text: 'Look at this',
      files: [path],
    });
    expect(splitAttached(withAttached('', [path])).text).toBe('');
  });

  it('leaves other lines and paths outside the inbox as words', () => {
    const body = 'Attached file: ../secret.txt';
    expect(splitAttached(body)).toEqual({ text: body, files: [] });
  });

  it('knows the kind and the name', () => {
    expect(fileKind(path)).toBe('image');
    expect(fileKind('a.M4A')).toBe('audio');
    expect(fileKind('a.lua')).toBe('other');
    expect(shortName(path)).toBe('cat.png');
  });
});
