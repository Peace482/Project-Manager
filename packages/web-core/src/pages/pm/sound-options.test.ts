import { describe, expect, it } from 'vitest';
import { optionsFolder, searchWords, soundMessage } from './sound-options';

const DAY = new Date(2026, 0, 5);

describe('sound options', () => {
  it('names the folder by day and purpose', () => {
    expect(optionsFolder('Sword hit, on ARMOR please!', DAY)).toBe(
      '2026-01-05-sword-hit-on-armor'
    );
    expect(optionsFolder('../..', DAY)).toBe('2026-01-05-sound');
  });

  it('searches for the words typed, without "sound for"', () => {
    expect(searchWords('sound for building being created')).toBe(
      'building being created'
    );
    expect(searchWords(' sword hit on armor ')).toBe('sword hit on armor');
    expect(soundMessage('Sounds for rain', DAY)).toContain(
      'word for word: "rain"'
    );
  });

  it('asks for sound effects, five choices and a stop', () => {
    const message = soundMessage(' sword hit\non armor ', DAY);
    expect(message.split('\n')[0]).toBe('Sound options: sword hit on armor');
    expect(message).toContain('pm/options/2026-01-05-sword-hit-on-armor/');
    expect(message).toContain('Option1 to Option5');
    expect(message).toContain('wait for my pick');
    expect(message).toContain('YouTube');
  });
});
