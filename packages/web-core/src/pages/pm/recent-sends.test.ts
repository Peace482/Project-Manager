import { describe, expect, it } from 'vitest';
import type { JobView } from 'shared/types';
import { recentSends } from './recent-sends';

const NOW = Date.parse('2026-12-23T12:00:00Z');

function job(id: string, finished: string | null): JobView {
  return {
    id,
    message: `${id}.md`,
    state: finished ? 'done' : 'running',
    started: '2026-12-23T01:00:00Z',
    finished,
    error: null,
    plan: false,
    label: null,
    waiting: false,
  };
}

const ids = (jobs: JobView[]) => recentSends(jobs, NOW).map((one) => one.id);

describe('recentSends', () => {
  const old = '2026-12-23T02:00:00Z';
  const fresh = '2026-12-23T11:30:00Z';

  it('keeps the newest three however old they are', () => {
    const jobs = ['a', 'b', 'c', 'd'].map((id) => job(id, old));
    expect(ids(jobs)).toEqual(['a', 'b', 'c']);
  });

  it('keeps every send that ended in the last hour or is running', () => {
    const jobs = [
      ...['a', 'b', 'c', 'd', 'e'].map((id) => job(id, fresh)),
      job('gone', old),
      job('running', null),
    ];
    expect(ids(jobs)).toEqual(['a', 'b', 'c', 'd', 'e', 'running']);
  });
});
