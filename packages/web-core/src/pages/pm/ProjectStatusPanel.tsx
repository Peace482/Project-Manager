import { type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CaretRightIcon } from '@phosphor-icons/react';
import { pmApi } from '@/shared/lib/api';
import { ERROR_TEXT } from './colors';
import { useDraft } from './drafts';
import { statusSections } from './status-sections';

/** A title that opens and closes what is under it. Stays as it was left. */
function Drop({
  id,
  title,
  openAtFirst = false,
  children,
}: {
  id: string;
  title: string;
  openAtFirst?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useDraft(id, openAtFirst);
  return (
    <div className="space-y-1">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex w-full items-center gap-half text-left text-sm font-medium text-high"
      >
        <CaretRightIcon
          size={14}
          weight="bold"
          className={`shrink-0 text-brand ${open ? 'rotate-90' : ''}`}
        />
        {title}
      </button>
      {open && <div className="space-y-1 pl-[1.25em]">{children}</div>}
    </div>
  );
}

function List({ items, mark }: { items: string[]; mark: string }) {
  if (items.length === 0) {
    return <p className="text-sm text-low">Nothing yet.</p>;
  }
  return (
    <ul className="space-y-1 text-sm">
      {items.map((item, index) => (
        <li key={index} className="flex items-start gap-half">
          <span aria-hidden="true" className="shrink-0 text-low">
            {mark}
          </span>
          <span className="text-normal">{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** One feature: a button that shows what it does. */
function Feature({ name, about }: { name: string; about: string }) {
  const [open, setOpen] = useDraft(`feature:${name}`, false);
  return (
    <li className="space-y-half">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className={`w-full rounded-sm border px-half py-half text-left text-sm text-high ${
          open ? 'border-brand bg-secondary' : ''
        }`}
      >
        {name}
      </button>
      {open && about && (
        <p className="px-half text-sm text-normal first-letter:uppercase">
          {about}
        </p>
      )}
    </li>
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
  const id = (part: string) => `${projectId}:status:${part}`;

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

          {empty ? (
            <p className="text-sm text-low">
              No checklist yet. Send a message about the project, such as what
              to do first, and one is made.
            </p>
          ) : (
            <>
              <Drop id={id('now')} title="What you can do now" openAtFirst>
                {parts.now.map((line, index) => (
                  <p key={index} className="text-sm text-normal">
                    {line}
                  </p>
                ))}
                {parts.features.length > 0 && (
                  <Drop id={id('features')} title="Features">
                    <ul className="space-y-half">
                      {parts.features.map((feature) => (
                        <Feature key={feature.name} {...feature} />
                      ))}
                    </ul>
                  </Drop>
                )}
              </Drop>
              <Drop id={id('next')} title={`Next steps (${parts.open.length})`}>
                <List items={parts.open} mark="☐" />
              </Drop>
              <Drop id={id('later')} title="Later">
                <List items={parts.later} mark="◇" />
              </Drop>
              <Drop id={id('done')} title={`Done (${parts.done.length})`}>
                <List items={parts.done} mark="☑" />
              </Drop>
            </>
          )}
        </>
      )}
    </aside>
  );
}
