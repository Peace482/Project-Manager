import { describe, expect, it } from 'vitest';
import {
  appendSpoken,
  barHeight,
  DOT_HEIGHT,
  LINE_HEIGHT,
  encodeWav,
  formatLength,
  isSilent,
} from './voice-audio';

describe('encodeWav', () => {
  it('writes a 16-bit mono WAV file', () => {
    const view = new DataView(
      encodeWav(new Float32Array([0, 1, -1, 2]), 16000)
    );
    const text = (offset: number) =>
      String.fromCharCode(
        ...[0, 1, 2, 3].map((i) => view.getUint8(offset + i))
      );

    expect(view.byteLength).toBe(44 + 8);
    expect(text(0)).toBe('RIFF');
    expect(text(8)).toBe('WAVE');
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(16000);
    expect(view.getUint32(40, true)).toBe(8);
    expect(view.getInt16(46, true)).toBe(32767);
    expect(view.getInt16(48, true)).toBe(-32767);
    // Too loud is clipped, not wrapped around.
    expect(view.getInt16(50, true)).toBe(32767);
  });
});

describe('isSilent', () => {
  it('is true only when there is no sound', () => {
    expect(isSilent(new Float32Array(100))).toBe(true);
    expect(isSilent(new Float32Array([0, 0.2, 0]))).toBe(false);
  });
});

describe('appendSpoken', () => {
  it('keeps what is already in the box', () => {
    expect(appendSpoken('', 'Hello.')).toBe('Hello.');
    expect(appendSpoken('First.', 'Second.')).toBe('First. Second.');
    expect(appendSpoken('First.\n', 'Second.')).toBe('First.\nSecond.');
    expect(appendSpoken('First.', '')).toBe('First.');
  });
});

describe('formatLength', () => {
  it('shows minutes and seconds', () => {
    expect(formatLength(5)).toBe('0:05');
    expect(formatLength(65)).toBe('1:05');
  });
});

describe('barHeight', () => {
  it('is a dot when quiet and a taller line when louder', () => {
    const at = (level: number) => barHeight(new Float32Array(8).fill(level));
    expect(at(0)).toBe(DOT_HEIGHT);
    expect(at(0.1)).toBeGreaterThan(at(0.05));
    expect(at(1)).toBe(LINE_HEIGHT);
  });
});
