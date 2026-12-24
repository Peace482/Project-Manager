import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { BroomIcon, ExportIcon } from '@phosphor-icons/react';
import { PrimaryButton } from '@vibe/ui/components/PrimaryButton';
import { pmApi } from '@/shared/lib/api';
import { ERROR_TEXT } from './colors';

/** Tidy puts job files away; Handoff writes one file to share. */
export function ProjectTools({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<string[]>([]);

  const tidy = useMutation({
    mutationFn: () => pmApi.tidy(projectId),
    onMutate: () => setMessage([]),
    onSuccess: ({ moved }) => {
      setMessage(
        moved.length === 0
          ? ['Nothing to move: pm/ is already tidy.']
          : [`Moved ${moved.length}. Nothing was deleted.`, ...moved]
      );
      void queryClient.invalidateQueries({
        queryKey: ['pm-status', projectId],
      });
    },
  });

  const handoff = useMutation({
    mutationFn: () => pmApi.handoff(projectId),
    onMutate: () => setMessage([]),
    onSuccess: ({ path, opened }) => {
      setMessage([
        opened
          ? 'Written. The folder is opening with HANDOFF.md selected.'
          : 'Written, but the folder could not be opened.',
        path,
      ]);
    },
  });

  const error = (tidy.error ?? handoff.error) as Error | null;

  return (
    <div className="space-y-half">
      <div className="flex flex-wrap gap-base">
        <PrimaryButton
          variant="secondary"
          disabled={tidy.isPending}
          onClick={() => {
            handoff.reset();
            tidy.mutate();
          }}
        >
          <BroomIcon weight="bold" />
          Tidy
        </PrimaryButton>
        <PrimaryButton
          variant="secondary"
          disabled={handoff.isPending}
          onClick={() => {
            tidy.reset();
            handoff.mutate();
          }}
        >
          <ExportIcon weight="bold" />
          Handoff
        </PrimaryButton>
      </div>
      {message.length > 0 && (
        <ul className="break-all text-xs text-low">
          {message.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className={`text-sm ${ERROR_TEXT}`}>
          {error.message}
        </p>
      )}
    </div>
  );
}
