import { describe, expect, it } from 'vitest';
import { optionFileUrl, optionKind, pickMessage } from './option-pick';

describe('option picks', () => {
  it('names the option and the folder', () => {
    expect(pickMessage('2026-12-25-hit', 2)).toBe(
      'Build option 2 from pm/options/2026-12-25-hit. Only that one, then stop.'
    );
  });

  it('shows pictures, plays sounds and copes with no file', () => {
    expect(optionKind({ file: 'a.SVG' })).toBe('image');
    expect(optionKind({ file: 'a.m4a' })).toBe('audio');
    expect(optionKind({ file: null })).toBe('none');
  });

  it('escapes names in the address', () => {
    expect(optionFileUrl('p', { folder: 'a b' }, 'c#.png')).toBe(
      '/api/pm/projects/p/options/a%20b/c%23.png'
    );
  });
});
