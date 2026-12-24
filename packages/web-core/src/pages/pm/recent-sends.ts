import type { JobView } from 'shared/types';

/** Finished sends leave the list this long after they end. */
const RECENT_MS = 60 * 60 * 1000;
/** The newest sends always stay, so the list still shows them next morning. */
const ALWAYS_SHOWN = 3;

/**
 * The sends worth showing, from a list that is newest first: everything
 * running, everything that ended in the last hour, and the newest few. There is
 * no upper limit. Older ones are still in the saved entries.
 */
export function recentSends(jobs: JobView[], now: number): JobView[] {
  return jobs.filter(
    (job, index) =>
      index < ALWAYS_SHOWN ||
      job.state === 'running' ||
      now - Date.parse(job.finished ?? job.started) < RECENT_MS
  );
}
