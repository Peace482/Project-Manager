import { type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { pmApi } from '@/shared/lib/api';
import { ERROR_TEXT } from './colors';
import { statusSections } from './status-sections';

/** One titled part of the panel, with its own scrolling when long. */
function Part({
  title,
  items,
  mark,
  height,
  className = '',
}: {
  title: ReactNode;
  items: string[];
  mark: string;
  height: string;
  className?: string;
}) {
  if (items.length === 0) return null;
  return (
    <div className={`space-y-1 ${className}`}>
      <h3 className="text-sm font-medium text-high">{title}</h3>
      <ul className={`${height} space-y-1 overflow-y-auto text-sm`}>
        {items.map((item, index) => (
          <li key={index} className="flex items-start gap-half">
            <span aria-hidden="true" className="shrink-0 text-low">
              {mark}
            </span>
            <span className="text-normal">{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Shows the project's pm/STATUS.md: today, next, later and done. */
export function ProjectStatusPanel({ projectId }: { projectId: string }) {
  const { data, error, isLoading } = useQuery({
    queryKey: ['pm-status', projectId],
    queryFn: () => pmApi.statusFile(projectId),
    enabled: !!projectId,
  });

  const percent =
    data && data.total > 0 ? Math.round((data.done / data.total) * 100) : 0;
  const parts = statusSections(data?.markdown ?? '');
  const empty = Object.values(parts).every((items) => items.length === 0);

  return (
    <aside className="sticky top-0 max-h-full w-64 shrink-0 space-y-3 overflow-y-auto rounded-sm border p-base">
      <h2 className="text-base font-medium text-high">Status</h2>

      {isLoading && <p className="text-sm text-low">Loading…</p>}
      {error && (
        <p className={`text-sm ${ERROR_TEXT}`} role="alert">
          {error.message || 'Could not read pm/STATUS.md.'}
        </p>
      )}

      {data && (
        <>
          <div className={data.total > 0 ? 'space-y-1' : 'hidden'}>
            <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full bg-brand"
                style={{ width: `${percent}%` }}
              />
            </div>
            <p className="text-xs text-low">
              {data.done} of {data.total} done ({percent}%)
            </p>
          </div>

          {empty && (
            <p className="text-sm text-low">
              No checklist yet. Send a message about the project, such as what
              to do first, and one is made.
            </p>
          )}
          <Part
            title="What you can do now"
            items={parts.now}
            mark="•"
            height="max-h-[30vh]"
          />
          <Part
            title={`Next steps (${parts.open.length})`}
            items={parts.open}
            mark="☐"
            height="max-h-[30vh]"
          />
          <Part
            title="Later: planned, not a next step"
            items={parts.later}
            mark="◇"
            height="max-h-[20vh]"
            className="rounded-sm border border-dashed border-brand p-half"
          />
          <Part
            title={`Done (${parts.done.length})`}
            items={parts.done}
            mark="☑"
            height="max-h-[30vh]"
          />
        </>
      )}
    </aside>
  );
}
