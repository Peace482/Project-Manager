import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  CheckIcon,
  CircleNotchIcon,
  StopCircleIcon,
  TrashIcon,
  WarningCircleIcon,
  XIcon,
} from '@phosphor-icons/react';
import { pmApi } from '@/shared/lib/api';
import type { ProjectView } from 'shared/types';
import { ERROR_TEXT } from './colors';
import { jobSummary, lastMessageDay, percentDone } from './project-summary';
import { rememberWork } from './server-down';
import { useFinishSound } from './finish-sound';

/** How often the list checks for running sends and new ticks. */
const POLL_MS = 5000;

const MARK =
  'inline-flex items-center gap-1 rounded-full border border-brand px-half text-xs text-brand';
const PROBLEM_MARK = `inline-flex items-center gap-1 rounded-full border border-current px-half text-xs ${ERROR_TEXT}`;
const ICON_BUTTON =
  'flex size-8 shrink-0 items-center justify-center rounded-sm border text-brand hover:bg-secondary disabled:opacity-50';

/** One project in the list: progress, marks, and a way to remove it. */
export function ProjectCard({ project }: { project: ProjectView }) {
  const queryClient = useQueryClient();
  const [removing, setRemoving] = useState(false);
  const [typed, setTyped] = useState('');

  const { data: status } = useQuery({
    queryKey: ['pm-status', project.id],
    queryFn: () => pmApi.statusFile(project.id),
    refetchOnMount: 'always',
    refetchInterval: POLL_MS,
  });
  const { data: jobs } = useQuery({
    queryKey: ['pm-jobs', project.id],
    queryFn: () => pmApi.listJobs(project.id),
    refetchOnMount: 'always',
    refetchIntervalInBackground: true,
    refetchInterval: POLL_MS,
  });
  const { data: entries } = useQuery({
    queryKey: ['pm-inbox', project.id],
    queryFn: () => pmApi.listInbox(project.id),
    refetchOnMount: 'always',
  });

  useFinishSound(jobs);

  // Noted so the server-down message can say what was being worked on.
  useEffect(() => {
    if (jobs) rememberWork(project.id, project.name, jobs);
  }, [project.id, project.name, jobs]);

  // Removes the project from the list only. Its folder stays as it is.
  const removeMutation = useMutation({
    mutationFn: () => pmApi.deleteProject(project.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pm-projects'] });
    },
  });

  const percent = status ? percentDone(status) : null;
  const { running, problem } = jobSummary(jobs ?? []);
  const day = lastMessageDay(entries ?? []);
  const matches = typed === project.name;

  const closeBox = () => {
    setRemoving(false);
    setTyped('');
    removeMutation.reset();
  };

  const handleRemove = (event: FormEvent) => {
    event.preventDefault();
    if (matches && !removeMutation.isPending) removeMutation.mutate();
  };

  return (
    <li className="space-y-half rounded-sm border p-base">
      <div className="flex items-start gap-half">
        <Link
          to="/pm/$projectId"
          params={{ projectId: project.id }}
          className="block min-w-0 flex-1 space-y-half"
        >
          <p className="font-medium text-high">{project.name}</p>
          <p className="break-all text-xs text-low">{project.folder_path}</p>
          {percent !== null && status ? (
            <>
              <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full bg-brand"
                  style={{ width: `${percent}%` }}
                />
              </div>
              <p className="text-xs text-low">
                {percent}% done · {status.done} of {status.total}
              </p>
            </>
          ) : (
            status && <p className="text-xs text-low">No checklist yet</p>
          )}
          <div className="flex flex-wrap items-center gap-half">
            {running > 0 && (
              <span className={MARK}>
                <CircleNotchIcon className="animate-spin" weight="bold" />
                {running} running
              </span>
            )}
            {problem === 'failed' && (
              <span className={PROBLEM_MARK}>
                <WarningCircleIcon weight="fill" />
                Last send failed
              </span>
            )}
            {problem === 'stopped' && (
              <span className={MARK}>
                <StopCircleIcon weight="bold" />
                Last send stopped
              </span>
            )}
            {project.folder_missing && (
              <span className={PROBLEM_MARK}>
                <WarningCircleIcon weight="fill" />
                Folder missing
              </span>
            )}
            {day && (
              <span className="text-xs text-low">Last message {day}</span>
            )}
          </div>
        </Link>
        <button
          type="button"
          onClick={() => (removing ? closeBox() : setRemoving(true))}
          aria-label={`Remove ${project.name}`}
          aria-expanded={removing}
          title="Remove from the list"
          className={ICON_BUTTON}
        >
          <TrashIcon />
        </button>
      </div>

      {removing && (
        <form
          onSubmit={handleRemove}
          className="space-y-half rounded-sm border border-brand p-half"
        >
          <p className="text-sm text-high">
            This takes the project off the list. Its folder and files are not
            deleted.
          </p>
          <label className="block text-sm text-low">
            Type <strong className="text-high">{project.name}</strong> to
            confirm
            <input
              type="text"
              autoFocus
              autoComplete="off"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              className="mt-1 w-full rounded-sm border bg-secondary px-base py-half text-high"
            />
          </label>
          <div className="flex justify-end gap-half">
            {matches && (
              <button
                type="submit"
                disabled={removeMutation.isPending}
                aria-label="Confirm removal"
                title="Remove"
                className={ICON_BUTTON}
              >
                <CheckIcon weight="bold" />
              </button>
            )}
            <button
              type="button"
              onClick={closeBox}
              aria-label="Keep the project"
              title="Keep the project"
              className={ICON_BUTTON}
            >
              <XIcon weight="bold" />
            </button>
          </div>
          {removeMutation.isError && (
            <p role="alert" className={`text-sm ${ERROR_TEXT}`}>
              Could not remove it: {(removeMutation.error as Error).message}
            </p>
          )}
        </form>
      )}
    </li>
  );
}
