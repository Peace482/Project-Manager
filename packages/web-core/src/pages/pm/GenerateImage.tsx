import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { PrimaryButton } from '@vibe/ui/components/PrimaryButton';
import type { GeneratePlan } from 'shared/types';
import { pmApi } from '@/shared/lib/api';
import { ERROR_TEXT } from './colors';
import { AttachedFiles } from './AttachedFiles';
import { NO_FILES, useDraft } from './drafts';
import { planLines } from './generate-plan';
import { PictureBox } from './PictureBox';
import { useRoute } from './route';
import { appendSpoken } from './voice-audio';
import { VoiceButton } from './VoiceButton';

/**
 * Generate image. The first press only says what will be used; nothing is
 * spent until the second button is pressed.
 */
export function GenerateImage({
  projectId,
  onStarted,
}: {
  projectId: string;
  onStarted: () => void;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useDraft(`${projectId}:image-open`, false);
  const route = useRoute({ canTell: false });
  const [description, setDescription] = useDraft(`${projectId}:image`, '');
  const [plan, setPlan] = useState<GeneratePlan | null>(null);
  // Pictures of what is already made, and of what is wanted.
  const [have, setHave] = useDraft(`${projectId}:image-have`, NO_FILES);
  const [want, setWant] = useDraft(`${projectId}:image-want`, NO_FILES);
  const empty = !description.trim() && have.length + want.length === 0;

  const add = useMutation({
    mutationFn: async ({
      files,
      into,
    }: {
      files: File[];
      into: typeof setHave;
    }) => {
      for (const file of files) {
        const { path } = await pmApi.attachFile(projectId, file);
        into((current) => [...current, path]);
      }
    },
    onMutate: () => setPlan(null),
  });

  const box = (
    title: string,
    hint: string,
    files: string[],
    into: typeof setHave
  ) => (
    <PictureBox
      title={title}
      hint={hint}
      onFiles={(added) => add.mutate({ files: added, into })}
    >
      <AttachedFiles
        projectId={projectId}
        files={files}
        onRemove={(path) => {
          into((current) => current.filter((one) => one !== path));
          setPlan(null);
        }}
      />
    </PictureBox>
  );

  const look = useMutation({
    mutationFn: () => pmApi.generatePlan(projectId),
    onSuccess: setPlan,
  });
  const generate = useMutation({
    mutationFn: () =>
      pmApi.generate(projectId, {
        description,
        have,
        want,
        new_agent: route.newAgent,
      }),
    onSuccess: () => {
      setDescription('');
      setHave([]);
      setWant([]);
      setPlan(null);
      setOpen(false);
      onStarted();
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: ['pm-inbox', projectId] }),
  });
  const error = add.error ?? look.error ?? generate.error;

  return (
    <div className="space-y-half">
      <PrimaryButton
        variant="secondary"
        onClick={() => {
          setOpen((current) => !current);
          setPlan(null);
        }}
        aria-expanded={open}
      >
        Generate image
      </PrimaryButton>
      {open && (
        <div className="space-y-half rounded-sm border p-base">
          <p className="text-xs text-low">
            Fill in what you like and leave the rest blank. Pictures can be
            pasted, dropped or chosen.
          </p>
          {box(
            'What you already have made',
            'So the new one fits in with it.',
            have,
            setHave
          )}
          {box(
            'What you want it to look like',
            'Reference pictures to be inspired by.',
            want,
            setWant
          )}
          <textarea
            aria-label="What you want, and any extra notes"
            placeholder="What you want, and any extra notes. e.g. a castle like the picture, but blue instead of red"
            value={description}
            rows={3}
            onChange={(e) => {
              setDescription(e.target.value);
              setPlan(null);
            }}
            onPaste={(e) => {
              const files = Array.from(e.clipboardData.files);
              if (files.length === 0 || e.clipboardData.getData('text/plain')) {
                return;
              }
              e.preventDefault();
              add.mutate({ files, into: setWant });
            }}
            className="w-full rounded-sm border bg-secondary px-base py-half text-sm text-high"
          />
          <VoiceButton
            onText={(spoken) => {
              setDescription((current) => appendSpoken(current, spoken));
              setPlan(null);
            }}
          />
          {plan ? (
            <div className="space-y-half rounded-sm border border-brand p-half">
              <ul className="list-disc pl-[1.5em] text-sm text-high">
                {planLines(plan).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              {route.choice}
              <PrimaryButton
                variant="default"
                disabled={route.blocked || generate.isPending}
                onClick={() => generate.mutate()}
              >
                {plan.stand_in ? 'Generate (test)' : 'Yes, use Lovable credits'}
              </PrimaryButton>
            </div>
          ) : (
            <PrimaryButton
              variant="default"
              disabled={empty || add.isPending || look.isPending}
              onClick={() => look.mutate()}
            >
              Show what it will use
            </PrimaryButton>
          )}
          {error && (
            <p role="alert" className={`text-sm ${ERROR_TEXT}`}>
              {(error as Error).message}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
