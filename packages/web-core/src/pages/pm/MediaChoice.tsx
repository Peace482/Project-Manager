import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { PrimaryButton } from '@vibe/ui/components/PrimaryButton';
import type { OptionSet } from 'shared/types';
import { pmApi } from '@/shared/lib/api';
import { asksForChange } from './asks-for-picture';
import { NO_FILES, useDraft } from './drafts';
import { withAttached } from './attached';
import { ERROR_TEXT } from './colors';
import { LovableTick } from './LovableTick';
import { MessageBox } from './MessageBox';
import { useRoute } from './route';
import { answerMessage, findAnswer, optionLetter } from './next-choices';
import {
  optionFileUrl,
  optionKind,
  optionsKey,
  ownAnswer,
  pickAnswer,
} from './option-pick';

/**
 * A multiple choice whose options are pictures or sounds, shown under the
 * answer that made them, with a blank one to write your own.
 */
export function MediaChoice({
  set,
  projectId,
  replyFilename,
  entryBodies,
  disabled,
  onSend,
}: {
  set: OptionSet;
  projectId: string;
  replyFilename: string;
  entryBodies: string[];
  disabled: boolean;
  onSend: (
    message: string,
    art?: boolean,
    newAgent?: boolean,
    now?: boolean
  ) => Promise<unknown>;
}) {
  const queryClient = useQueryClient();
  // An option's number, or 'own' for the blank one.
  const draft = `${projectId}:set:${replyFilename}:${set.folder}`;
  const [picked, setPicked] = useDraft<number | 'own' | null>(
    `${draft}:picked`,
    null
  );
  const [note, setNote] = useDraft(`${draft}:note`, '');
  const [files, setFiles] = useDraft(`${draft}:files`, NO_FILES);
  const [art, setArt] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const route = useRoute();

  const answered =
    findAnswer(entryBodies, set.title, replyFilename) ??
    (set.picked === null ? null : `You picked option ${set.picked}.`);
  const pictures = set.options.some((o) => optionKind(o) === 'image');
  const useArt = pictures && (art ?? asksForChange(note));
  const ready =
    picked === 'own' ? note.trim() !== '' || files.length > 0 : picked !== null;

  const send = async () => {
    const chosen = set.options.find((o) => o.number === picked);
    const answer =
      picked === 'own'
        ? ownAnswer(set, note)
        : chosen && pickAnswer(set, chosen);
    if (!answer) return;
    setError(null);
    setSending(true);
    try {
      const message = answerMessage(set.title, answer, replyFilename);
      await onSend(
        withAttached(message, picked === 'own' ? files : []),
        picked === 'own' && useArt,
        route.newAgent,
        route.now
      );
      // Moved only after the pick has gone.
      if (chosen) {
        await pmApi.pickOption(projectId, set.folder, {
          number: chosen.number,
        });
      }
      void queryClient.invalidateQueries({ queryKey: optionsKey(projectId) });
    } catch (err) {
      setError(`Could not send: ${(err as Error).message}`);
    }
    setSending(false);
  };

  const shown =
    answered === null
      ? set.options
      : set.options.filter((o) => o.number === set.picked);

  return (
    <div className="space-y-half rounded-sm border border-brand bg-primary p-base">
      <p className="text-sm font-semibold text-high">{set.title}</p>
      {answered !== null && (
        <p className="whitespace-pre-wrap break-words text-sm text-brand">
          Answered. {answered}
        </p>
      )}
      {shown.map((option) => {
        const kind = optionKind(option);
        const url = option.file && optionFileUrl(projectId, set, option.file);
        const selected = picked === option.number;
        const choose = () => setPicked(option.number);
        return (
          <div
            key={option.number}
            className={`space-y-half rounded-sm border p-half ${
              selected ? 'border-brand bg-secondary' : ''
            }`}
          >
            <button
              type="button"
              aria-pressed={selected}
              disabled={answered !== null}
              onClick={choose}
              className="flex w-full gap-base text-left text-sm text-high"
            >
              <span className="font-semibold text-brand">
                {optionLetter(set.options.indexOf(option))}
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
                onClick={answered === null ? choose : undefined}
                className="max-h-64 max-w-full cursor-pointer rounded-sm border object-contain"
              />
            )}
            {url && kind === 'audio' && (
              <audio controls preload="metadata" src={url} />
            )}
          </div>
        );
      })}
      {answered === null && (
        <>
          <button
            type="button"
            aria-pressed={picked === 'own'}
            onClick={() => setPicked('own')}
            className={`flex w-full gap-base rounded-sm border p-half text-left text-sm text-high ${
              picked === 'own' ? 'border-brand bg-secondary' : ''
            }`}
          >
            <span className="font-semibold text-brand">
              {optionLetter(set.options.length)}
            </span>
            <span className="min-w-0 flex-1">Something else</span>
          </button>
          {picked === 'own' && (
            <>
              <MessageBox
                projectId={projectId}
                label="Your own answer, e.g. I like A and B, mix them"
                text={note}
                onText={setNote}
                files={files}
                onFiles={setFiles}
              />
              {pictures && <LovableTick checked={useArt} onChange={setArt} />}
            </>
          )}
          {route.choice}
          <PrimaryButton
            variant="default"
            disabled={disabled || route.blocked || sending || !ready}
            onClick={() => void send()}
          >
            Enter
          </PrimaryButton>
        </>
      )}
      {error && (
        <p role="alert" className={`text-sm ${ERROR_TEXT}`}>
          {error}
        </p>
      )}
    </div>
  );
}
