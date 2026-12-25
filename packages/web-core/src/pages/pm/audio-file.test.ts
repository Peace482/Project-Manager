import { describe, expect, it } from 'vitest';
import { splitSamples } from './audio-file';

describe('splitting long sound', () => {
  it('leaves short sound whole', () => {
    const samples = new Float32Array(10).fill(1);
    expect(splitSamples(samples, 10, 4, 2)).toEqual([samples]);
  });

  it('cuts at the quiet moment and loses nothing', () => {
    const samples = new Float32Array(25).fill(1);
    samples.fill(0, 6, 8);
    const pieces = splitSamples(samples, 10, 4, 2);
    expect(pieces[0].length).toBe(7);
    expect(pieces.every((piece) => piece.length <= 10)).toBe(true);
    expect(pieces.reduce((sum, piece) => sum + piece.length, 0)).toBe(25);
  });
});
