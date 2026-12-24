import { describe, expect, it } from 'vitest';
import { answerMessage, findAnswer, parseChoices } from './next-choices';

const reply = `## Next steps
[[CHOICES]]
ASK: Save to GitHub?
YES: It is backed up.
NO: It stays on this PC.
PICK: Which colour?
OPTION: Purple - stands out
OPTION: Green - calm
TASK: Restart VS Code.
An extra line.`;

describe('parseChoices', () => {
  it('reads each kind and keeps other lines as text', () => {
    const { text, choices } = parseChoices(reply);
    expect(text).toBe('## Next steps\nAn extra line.');
    expect(choices.map((choice) => choice.kind)).toEqual([
      'ask',
      'pick',
      'task',
    ]);
    expect(choices[1]).toMatchObject({
      options: ['Purple - stands out', 'Green - calm'],
    });
  });

  it('keeps each explanation with what it explains', () => {
    const { text, choices } = parseChoices(`[[CHOICES]]
ASK: Save?
YES: Saved.
NO: Not saved.
MORE: Saving keeps a copy.
PICK: Which?
OPTION: One
OPTION: Two
MORE: Two means this.
TASK: Refresh.
MORE: Press F5.`);
    expect(text).toBe('');
    expect(choices).toMatchObject([
      { kind: 'ask', more: 'Saving keeps a copy.' },
      { kind: 'pick', more: { 1: 'Two means this.' } },
      { kind: 'task', more: 'Press F5.' },
    ]);
  });

  it('leaves an answer without choices unchanged', () => {
    expect(parseChoices('Hello')).toEqual({ text: 'Hello', choices: [] });
  });
});

describe('findAnswer', () => {
  it('finds a saved answer for the same question and reply only', () => {
    const saved = answerMessage('Save?', 'Yes.', 'a.md');
    expect(findAnswer([saved], 'Save?', 'a.md')).toBe('Yes.');
    expect(findAnswer([saved], 'Save?', 'b.md')).toBeNull();
  });
});
