import { describe, expect, it } from 'vitest';
import type { InboxItem, JobView } from 'shared/types';
import { jobSummary, lastMessageDay, percentDone } from './project-summary';

const job = (state: string, started: string) =>
  ({ state, started }) as unknown as JobView;

describe('jobSummary', () => {
  it('counts running sends and reports the newest finished problem', () => {
    const jobs = [
      job('running', '2026-12-23T10:00:00Z'),
      job('done', '2026-12-21T10:00:00Z'),
      job('failed', '2026-12-22T10:00:00Z'),
    ];
    expect(jobSummary(jobs)).toEqual({ running: 1, problem: 'failed' });
  });

  it('drops an old problem once a newer send finished well', () => {
    const jobs = [
      job('stopped', '2026-12-21T10:00:00Z'),
      job('done', '2026-12-22T10:00:00Z'),
    ];
    expect(jobSummary(jobs)).toEqual({ running: 0, problem: null });
  });
});

describe('percentDone', () => {
  it('is null without a checklist', () => {
    expect(percentDone({ markdown: '', done: 0, total: 0 })).toBeNull();
    expect(percentDone({ markdown: '', done: 12, total: 30 })).toBe(40);
  });
});

describe('lastMessageDay', () => {
  it('is null without messages', () => {
    expect(lastMessageDay([])).toBeNull();
    const entry = { saved: '2026-12-22T10:00:00Z' } as unknown as InboxItem;
    expect(lastMessageDay([entry])).toBe(
      new Date('2026-12-22T10:00:00Z').toLocaleDateString()
    );
  });
});
