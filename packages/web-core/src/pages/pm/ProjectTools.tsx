import { type ReactNode, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  BroomIcon,
  CaretDownIcon,
  ExportIcon,
  GameControllerIcon,
} from '@phosphor-icons/react';
import { PrimaryButton } from '@vibe/ui/components/PrimaryButton';
import { pmApi } from '@/shared/lib/api';
import { ERROR_TEXT } from './colors';
import { useDraft } from './drafts';

/**
 * Tidy puts job files away; Handoff writes one file to share. The game
 * development tools sit in a drop-down beside them.
 */
export function ProjectTools({
  projectId,
  children,
}: {
  projectId: string;
  /** The game development tools. */
  children: ReactNode;
}) {
  const [game, setGame] = useDraft(`${projectId}:game-open`, false);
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
        <PrimaryButton
          variant="secondary"
          aria-expanded={game}
          onClick={() => setGame((current) => !current)}
        >
          <GameControllerIcon weight="bold" />
          Game development
          <CaretDownIcon weight="bold" className={game ? 'rotate-180' : ''} />
        </PrimaryButton>
      </div>
      {/* Hidden rather than removed, so half-typed words are kept. */}
      <div
        className={
          game ? 'space-y-half border-l-4 border-l-brand pl-base' : 'hidden'
        }
      >
        {children}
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
