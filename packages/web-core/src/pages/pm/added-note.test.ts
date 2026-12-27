import { describe, expect, it } from 'vitest';
import { addedNote } from './added-note';

describe('what happened to an added message', () => {
  it('says so in plain words', () => {
    expect(addedNote({ to: 'a.md', state: 'waiting' })).toContain(
      'current step'
    );
    expect(addedNote({ to: 'a.md', state: 'dropped' })).toContain('Not read');
  });
});
