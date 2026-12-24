import type { InboxItem, JobView, StatusView } from 'shared/types';

/** What a project card says about its sends. */
export function jobSummary(jobs: JobView[]) {
  const running = jobs.filter((job) => job.state === 'running').length;
  // The newest send that has finished, one way or another.
  const last = jobs
    .filter((job) => job.state !== 'running')
    .sort((a, b) => Date.parse(b.started) - Date.parse(a.started))[0];
  const problem =
    last?.state === 'failed' || last?.state === 'stopped' ? last.state : null;
  return { running, problem };
}

/** Percent of the checklist that is ticked, or null when there is none. */
export function percentDone(status: StatusView): number | null {
  if (status.total === 0) return null;
  return Math.round((status.done / status.total) * 100);
}

/** The day of the newest message. Days only, never times. */
export function lastMessageDay(entries: InboxItem[]): string | null {
  const newest = Math.max(
    ...entries.map((entry) => Date.parse(entry.saved ?? '') || 0),
    0
  );
  return newest ? new Date(newest).toLocaleDateString() : null;
}
