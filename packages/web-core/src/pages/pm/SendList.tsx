import {
  CheckCircleIcon,
  CircleNotchIcon,
  HourglassIcon,
  StopCircleIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';
import { PrimaryButton } from '@vibe/ui/components/PrimaryButton';
import type { JobState, JobView } from 'shared/types';
import { ERROR_TEXT } from './colors';

/** The id of a saved message's place on the page, for jumping to it. */
export const entryElementId = (filename: string) => `entry-${filename}`;

/** Scrolls to a saved message and flashes an outline around it. */
function jumpTo(filename: string) {
  const entry = document.getElementById(entryElementId(filename));
  if (!entry) return;
  entry.scrollIntoView({ behavior: 'smooth', block: 'start' });
  entry.animate(
    [
      { outline: '3px solid hsl(var(--brand))' },
      { outline: '3px solid transparent' },
    ],
    { duration: 2000, easing: 'ease-in' }
  );
}

const SYMBOLS: Record<
  JobState,
  { Icon: typeof CheckCircleIcon; name: string; look: string }
> = {
  running: {
    Icon: CircleNotchIcon,
    name: 'Running',
    look: 'animate-spin text-brand',
  },
  done: { Icon: CheckCircleIcon, name: 'Done', look: 'text-brand' },
  stopped: { Icon: StopCircleIcon, name: 'Stopped', look: 'text-low' },
  failed: { Icon: WarningCircleIcon, name: 'Failed', look: ERROR_TEXT },
};

/** A finished send that has yet to add its changes to the project. */
const WAITING = {
  Icon: HourglassIcon,
  name: 'Finished, waiting for another send before adding its changes',
  look: 'text-brand',
};

/** Date of a send: no year and no seconds. */
function sendDate(value: string) {
  return new Date(value).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/**
 * One line for each send: a symbol for how it went and a few words for what it
 * is. Pressing the line jumps to the saved entry, where any error is in full.
 */
export function SendList({
  jobs,
  fallbackLabel,
  onStop,
  stopping,
}: {
  jobs: JobView[];
  /** What to show until the send has its few words. */
  fallbackLabel: (filename: string) => string;
  onStop: (jobId: string) => void;
  stopping: boolean;
}) {
  return (
    <ul className="space-y-1">
      {jobs.map((job) => {
        const { Icon, name, look } = job.waiting ? WAITING : SYMBOLS[job.state];
        const hint = job.error ? `${name}: ${job.error}` : name;
        return (
          <li
            key={job.id}
            className="flex items-center gap-half rounded-sm border p-half text-sm"
          >
            <button
              type="button"
              onClick={() => jumpTo(job.message)}
              title={`${hint}\nGo to the saved entry`}
              className="flex min-w-0 flex-1 items-center gap-half text-left hover:underline"
            >
              <span role="img" aria-label={hint} className="shrink-0">
                <Icon className={`size-icon-base ${look}`} weight="bold" />
              </span>
              <span className="min-w-0 flex-1 truncate text-high">
                {job.plan && 'Plan · '}
                {job.waiting && 'Waiting to be added · '}
                {job.label ?? fallbackLabel(job.message)}
              </span>
              <span className="shrink-0 text-xs text-low">
                {sendDate(job.started)}
              </span>
            </button>
            {job.state === 'running' && (
              <PrimaryButton
                variant="secondary"
                onClick={() => onStop(job.id)}
                disabled={stopping}
              >
                {job.waiting ? 'Discard' : 'Stop'}
              </PrimaryButton>
            )}
          </li>
        );
      })}
    </ul>
  );
}
