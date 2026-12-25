import { describe, expect, it } from 'vitest';
import { asksForPicture, mentionsPicture } from './asks-for-picture';

describe('asking for a picture in the inbox', () => {
  it('notices a request', () => {
    for (const message of [
      'Generate an image of a castle',
      'Make a picture like this one, but blue instead of red',
      'Here is my wall.\nCan you make me a stone tower icon?',
      'Okay. Please draw some art for the shop',
    ]) {
      expect(asksForPicture(message), message).toBe(true);
    }
  });

  it('stays quiet when pictures are only talked about', () => {
    for (const message of [
      'I want the option to click the generate image thing',
      'Make the generate image button smaller',
      'so like if it says in the inbox generate an image I want to do that',
      'Why does the picture not show?',
      'Fix the jump bug',
    ]) {
      expect(asksForPicture(message), message).toBe(false);
    }
  });

  it('knows when to offer the box', () => {
    expect(mentionsPicture('the picture is wrong')).toBe(true);
    expect(mentionsPicture('fix the jump')).toBe(false);
  });
});
