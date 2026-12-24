import type { JobView } from 'shared/types';

/**
 * What was last seen running in each project, kept in the browser so it can be
 * named while the server is down and cannot be asked.
 */
const KEY = 'pm-working';

type Work = Record<string, { project: string; task: string }>;

function read(): Work {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Work;
  } catch {
    return {};
  }
}

/** Notes what is running in a project now, or that nothing is. */
export function rememberWork(
  projectId: string,
  projectName: string,
  jobs: JobView[]
) {
  const work = read();
  const running = jobs.filter((job) => job.state === 'running');
  if (running.length === 0) {
    delete work[projectId];
  } else {
    work[projectId] = {
      project: projectName,
      task: running.map((job) => job.label ?? 'a send').join(', '),
    };
  }
  localStorage.setItem(KEY, JSON.stringify(work));
}

export const rememberedWork = () => Object.values(read());

/**
 * True when an error means the server could not be reached, as opposed to the
 * server answering with a reason. While it is down, the page's own server
 * answers 500 with no message.
 */
export function isServerDown(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (error instanceof TypeError) return true;
  const status = (error as { status?: number }).status;
  return (
    status !== undefined &&
    status >= 500 &&
    (error.message === 'Internal Server Error' ||
      error.message === 'Bad Gateway' ||
      error.message === 'Service Unavailable' ||
      error.message === `Request failed with status ${status}`)
  );
}
