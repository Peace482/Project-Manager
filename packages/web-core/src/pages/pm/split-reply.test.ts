import { describe, expect, it } from 'vitest';
import { splitReply } from './split-reply';

describe('splitReply', () => {
  it('splits the two versions', () => {
    expect(splitReply('[[SIMPLE]]\nEasy.\n\n[[TECHNICAL]]\nHard.')).toEqual({
      simple: 'Easy.',
      technical: 'Hard.',
    });
  });

  it('keeps text written before the first marker', () => {
    expect(
      splitReply('Note.\r\n[[SIMPLE]]\r\nEasy.\r\n[[TECHNICAL]]\r\nHard.')
    ).toEqual({ simple: 'Note.\n\nEasy.', technical: 'Hard.' });
  });

  it('leaves other answers alone', () => {
    expect(splitReply('Just an answer.')).toBeNull();
    expect(splitReply('[[SIMPLE]]\nEasy.')).toBeNull();
    expect(splitReply('[[SIMPLE]]\nEasy.\n[[TECHNICAL]]\n')).toBeNull();
  });
});
