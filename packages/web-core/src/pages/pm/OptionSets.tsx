import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PrimaryButton } from '@vibe/ui/components/PrimaryButton';
import type { OptionSet } from 'shared/types';
import { pmApi } from '@/shared/lib/api';
import { ERROR_TEXT } from './colors';
import { optionLetter } from './next-choices';
import { optionFileUrl, optionKind, pickMessage } from './option-pick';

export const optionsKey = (projectId: string) => ['pm-options', projectId];

type Props = {
  projectId: string;
  disabled: boolean;
  /** Puts the text in the message box and sends it. */
  onSend: (message: string) => Promise<unknown>;
};

/** One set of choices: A, B, C cards with a picture or a player each. */
function SetCard({
  set,
  projectId,
  disabled,
  onSend,
}: Props & { set: OptionSet }) {
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<number | null>(null);
  const pick = useMutation({
    mutationFn: async (number: number) => {
      // Sent first: nothing is moved unless the pick has gone.
      await onSend(pickMessage(set.folder, number));
      await pmApi.pickOption(projectId, set.folder, { number });
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: optionsKey(projectId) }),
  });

  return (
    <div className="space-y-half rounded-sm border border-brand bg-primary p-base">
      <p className="text-sm font-semibold text-high">{set.title}</p>
      <p className="break-all text-xs text-low">pm/options/{set.folder}</p>
      {set.options.map((option, index) => {
        const kind = optionKind(option);
        const url = option.file && optionFileUrl(projectId, set, option.file);
        const selected = picked === option.number;
        return (
          <div
            key={index}
            className={`space-y-half rounded-sm border p-half ${
              selected ? 'border-brand bg-secondary' : ''
            }`}
          >
            <button
              type="button"
              aria-pressed={selected}
              onClick={() => setPicked(option.number)}
              className="flex w-full gap-base text-left text-sm text-high"
            >
              <span className="font-semibold text-brand">
                {optionLetter(index)}
              </span>
              <span className="min-w-0 flex-1 break-words">
                {option.description || option.file}
              </span>
            </button>
            {url && kind === 'image' && (
              // Pressing the picture chooses it too.
              <img
                src={url}
                alt={option.description}
                onClick={() => setPicked(option.number)}
                className="max-h-64 max-w-full cursor-pointer rounded-sm border object-contain"
              />
            )}
            {url && kind === 'audio' && (
              <audio controls preload="metadata" src={url} />
            )}
          </div>
        );
      })}
      <PrimaryButton
        variant="default"
        disabled={disabled || picked === null || pick.isPending}
        onClick={() => {
          if (picked !== null) pick.mutate(picked);
        }}
      >
        Enter
      </PrimaryButton>
      {pick.error && (
        <p role="alert" className={`text-sm ${ERROR_TEXT}`}>
          {(pick.error as Error).message}
        </p>
      )}
    </div>
  );
}

/** The choices waiting in the project's pm/options/ folder. */
export function OptionSets(props: Props) {
  const { data: sets } = useQuery({
    queryKey: optionsKey(props.projectId),
    queryFn: () => pmApi.listOptions(props.projectId),
    // Choices can arrive from any send, so look now and then.
    refetchInterval: 10_000,
  });
  if (!sets?.length) return null;
  return (
    <section className="space-y-2">
      <h2 className="text-base font-medium text-high">Choose one</h2>
      {sets.map((set) => (
        <SetCard key={set.folder} set={set} {...props} />
      ))}
    </section>
  );
}
