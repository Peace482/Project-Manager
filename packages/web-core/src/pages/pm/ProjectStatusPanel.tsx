import { useQuery } from '@tanstack/react-query';
import { pmApi } from '@/shared/lib/api';
import { ERROR_TEXT } from './colors';

/** One line of STATUS.md: a heading, a checkbox item, or plain text. */
function ChecklistLine({ line }: { line: string }) {
  const box = line.match(/^\s*- \[([ xX])\] (.*)$/);
  if (box) {
    const checked = box[1] !== ' ';
    return (
      <li className="flex items-start gap-half">
        <span aria-hidden="true" className="mt-0.5 text-low">
          {checked ? '☑' : '☐'}
        </span>
        <span className={checked ? 'text-low line-through' : ''}>{box[2]}</span>
      </li>
    );
  }
  const heading = line.match(/^#{1,6}\s+(.*)$/);
  if (heading) {
    return <li className="pt-half font-medium text-high">{heading[1]}</li>;
  }
  if (line.trim() === '') return null;
  return <li className="text-low">{line}</li>;
}

/** The words of every box that is not ticked. */
function openItems(markdown: string): string[] {
  return markdown
    .split('\n')
    .map((line) => line.match(/^\s*- \[ \] (.*)$/)?.[1])
    .filter((item): item is string => item !== undefined);
}

/** Shows the project's pm/STATUS.md as a checklist with progress. */
export function ProjectStatusPanel({ projectId }: { projectId: string }) {
  const { data, error, isLoading } = useQuery({
    queryKey: ['pm-status', projectId],
    queryFn: () => pmApi.statusFile(projectId),
    enabled: !!projectId,
  });

  const open = openItems(data?.markdown ?? '');
  const percent =
    data && data.total > 0 ? Math.round((data.done / data.total) * 100) : 0;

  return (
    <aside className="sticky top-0 w-64 shrink-0 space-y-3 rounded-sm border p-base">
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

          {/* At the top, so what is left is never buried among ticked lines. */}
          {open.length > 0 && (
            <div className="space-y-1">
              <p className="text-sm font-medium text-high">
                Not done yet ({open.length})
              </p>
              <ul className="max-h-[30vh] space-y-1 overflow-y-auto text-sm text-normal">
                {open.map((item, index) => (
                  <ChecklistLine key={index} line={`- [ ] ${item}`} />
                ))}
              </ul>
              <p className="pt-half text-sm font-medium text-high">
                Everything
              </p>
            </div>
          )}

          {data.markdown.trim() === '' ? (
            <p className="text-sm text-low">
              No checklist yet. Send a message about the project, such as what
              to do first, and one is made.
            </p>
          ) : (
            <ul className="max-h-[40vh] space-y-1 overflow-y-auto text-sm text-normal">
              {data.markdown.split('\n').map((line, index) => (
                <ChecklistLine key={index} line={line} />
              ))}
            </ul>
          )}
        </>
      )}
    </aside>
  );
}
