import { describe, expect, it } from 'vitest';
import type { JobView } from 'shared/types';
import { justFinished } from './finish-sound';

const job = (state: JobView['state']) => ({ id: 'a', state }) as JobView;

describe('justFinished', () => {
  const wasRunning = new Set(['a']);

  it('is true for a send that was running and ended by itself', () => {
    expect(justFinished(wasRunning, [job('done')])).toBe(true);
    expect(justFinished(wasRunning, [job('failed')])).toBe(true);
  });

  it('is false for a running, stopped or long finished send', () => {
    expect(justFinished(wasRunning, [job('running')])).toBe(false);
    expect(justFinished(wasRunning, [job('stopped')])).toBe(false);
    expect(justFinished(new Set(), [job('done')])).toBe(false);
  });
});
