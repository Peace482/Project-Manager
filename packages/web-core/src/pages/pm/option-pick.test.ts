import { describe, expect, it } from 'vitest';
import type { OptionSet } from 'shared/types';
import {
  optionFileUrl,
  optionKind,
  ownAnswer,
  pickAnswer,
  setsByReply,
} from './option-pick';
import { answerMessage, findAnswer } from './next-choices';

const SET: OptionSet = {
  folder: '2026-12-25-hit',
  title: 'Which hit?',
  made: '2026-01-02T10:00:00Z',
  picked: null,
  options: [
    { number: 1, description: 'Clang', file: 'a.ogg' },
    { number: 2, description: 'Thud', file: null },
  ],
};

const entry = (running: boolean, ...saved: string[]) => ({
  reply: { running },
  replies: saved.map((at) => ({ filename: at, saved: at })),
});

describe('option picks', () => {
  it('names the option and the folder', () => {
    expect(pickAnswer(SET, SET.options[1])).toBe(
      'I choose B: Thud\nBuild option 2 from pm/options/2026-12-25-hit. Only that one, then stop.'
    );
    expect(ownAnswer(SET, ' mix them ')).toContain('A is a.ogg, B is number 2');
  });

  it('knows a question was answered even with files attached', () => {
    const message = `${answerMessage('Which hit?', 'Both', 'r.md')}\nAttached file: pm/inbox/files/a.png`;
    expect(findAnswer([message], 'Which hit?', 'r.md')).toBe('Both');
  });

  it('puts a set under the first answer after it was made', () => {
    const before = '2026-01-02T09:00:00Z';
    const after = '2026-01-02T10:05:00Z';
    const later = '2026-01-02T11:00:00Z';
    const where = (entries: ReturnType<typeof entry>[]) => [
      ...setsByReply(entries, [SET]).keys(),
    ];
    expect(where([entry(false, later), entry(false, after, before)])).toEqual([
      after,
    ]);
    expect(where([entry(false, before)])).toEqual([before]);
    expect(where([entry(true), entry(false, before)])).toEqual([]);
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
