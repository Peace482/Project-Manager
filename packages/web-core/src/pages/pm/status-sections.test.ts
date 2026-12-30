import { describe, expect, it } from 'vitest';
import { statusSections } from './status-sections';

const TEXT = [
  '# X: Status',
  '## What you can do now',
  '- Play a match.',
  '## Next, in this order',
  '- [ ] Fix jumping',
  '- [x] Add sounds (2026-12-25; tried once)',
  '## Later',
  '- A single-player campaign',
  '- [ ] More realms',
  '## Done',
  '- [x] Made the [first map](map.md) (2026-12-21)',
].join('\r\n');

describe('the status panel', () => {
  it('sorts the file, whatever its line endings', () => {
    expect(statusSections(TEXT)).toEqual({
      now: ['Play a match.'],
      open: ['Fix jumping'],
      later: ['A single-player campaign', 'More realms'],
      done: ['Add sounds', 'Made the first map'],
    });
  });
});
