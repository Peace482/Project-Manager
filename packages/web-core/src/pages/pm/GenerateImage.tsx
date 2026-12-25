import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { PrimaryButton } from '@vibe/ui/components/PrimaryButton';
import type { GeneratePlan } from 'shared/types';
import { pmApi } from '@/shared/lib/api';
import { ERROR_TEXT } from './colors';
import { planLines } from './generate-plan';

/**
 * Generate image. The first press only says what will be used; nothing is
 * spent until the second button is pressed.
 */
export function GenerateImage({
  projectId,
  disabled,
  onStarted,
}: {
  projectId: string;
  /** True while a send runs: Generate waits for it. */
  disabled: boolean;
  onStarted: () => void;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [description, setDescription] = useState('');
  const [plan, setPlan] = useState<GeneratePlan | null>(null);

  const look = useMutation({
    mutationFn: () => pmApi.generatePlan(projectId),
    onSuccess: setPlan,
  });
  const generate = useMutation({
    mutationFn: () => pmApi.generate(projectId, { description }),
    onSuccess: () => {
      setDescription('');
      setPlan(null);
      setOpen(false);
      onStarted();
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: ['pm-inbox', projectId] }),
  });
  const error = look.error ?? generate.error;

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
          <textarea
            aria-label="What should the picture show?"
            placeholder="What should the picture show?"
            value={description}
            rows={3}
            onChange={(e) => {
              setDescription(e.target.value);
              setPlan(null);
            }}
            className="w-full rounded-sm border bg-secondary px-base py-half text-sm text-high"
          />
          {plan ? (
            <div className="space-y-half rounded-sm border border-brand p-half">
              <ul className="list-disc pl-[1.5em] text-sm text-high">
                {planLines(plan).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <PrimaryButton
                variant="default"
                disabled={disabled || generate.isPending}
                onClick={() => generate.mutate()}
              >
                {plan.stand_in ? 'Generate (test)' : 'Yes, use Lovable credits'}
              </PrimaryButton>
            </div>
          ) : (
            <PrimaryButton
              variant="default"
              disabled={!description.trim() || look.isPending}
              onClick={() => look.mutate()}
            >
              Show what it will use
            </PrimaryButton>
          )}
          {disabled && (
            <p className="text-xs text-low">
              Wait for the running sends to finish first.
            </p>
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
