import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { XIcon } from '@phosphor-icons/react';
import { PrimaryButton } from '@vibe/ui/components/PrimaryButton';
import { pmApi } from '@/shared/lib/api';
import { ERROR_TEXT } from './colors';

export const refsKey = (projectId: string) => ['pm-refs', projectId];

/** The "Use reference photos" setting and, when on, the pictures themselves. */
export function RefPictures({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const { data } = useQuery({
    queryKey: refsKey(projectId),
    queryFn: () => pmApi.refs(projectId),
  });
  const change = useMutation({
    mutationFn: async (action: () => Promise<unknown>) => {
      await action();
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: refsKey(projectId) }),
  });

  const add = (files: File[]) => {
    if (files.length === 0) return;
    change.mutate(async () => {
      for (const file of files) await pmApi.addRef(projectId, file);
    });
  };

  if (!data) return null;
  return (
    <div className="space-y-half">
      <label className="flex items-center gap-half text-sm text-high">
        <input
          type="checkbox"
          checked={data.enabled}
          onChange={(e) => {
            const enabled = e.target.checked;
            change.mutate(() => pmApi.useRefs(projectId, { enabled }));
          }}
        />
        Use reference photos
      </label>
      {data.enabled && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            add(Array.from(e.dataTransfer.files));
          }}
          className={`space-y-half rounded-sm border border-dashed p-base ${
            over ? 'border-brand bg-secondary' : ''
          }`}
        >
          <p className="text-xs text-low">
            Drop pictures here. They are kept in pm/refs/, outside Git, and are
            sent to Lovable only when you press Generate.
          </p>
          <ul className="flex flex-wrap gap-base">
            {data.files.map((name) => (
              <li key={name} className="flex items-start gap-half">
                <img
                  src={`/api/pm/projects/${projectId}/refs/files/${encodeURIComponent(name)}`}
                  alt={name}
                  title={name}
                  className="max-h-24 max-w-full rounded-sm border object-contain"
                />
                <button
                  type="button"
                  aria-label={`Remove ${name}`}
                  title="Remove"
                  onClick={() =>
                    change.mutate(() => pmApi.removeRef(projectId, name))
                  }
                  className="text-low hover:text-brand"
                >
                  <XIcon size={16} weight="bold" />
                </button>
              </li>
            ))}
          </ul>
          <PrimaryButton
            variant="secondary"
            onClick={() => input.current?.click()}
            disabled={change.isPending}
          >
            Choose pictures
          </PrimaryButton>
          <input
            ref={input}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
            aria-label="Choose pictures"
            className="hidden"
            onChange={(e) => {
              add(Array.from(e.target.files ?? []));
              e.target.value = '';
            }}
          />
        </div>
      )}
      {change.error && (
        <p role="alert" className={`text-sm ${ERROR_TEXT}`}>
          {(change.error as Error).message}
        </p>
      )}
    </div>
  );
}
