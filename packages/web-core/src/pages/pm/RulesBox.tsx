import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheckIcon } from '@phosphor-icons/react';
import { PrimaryButton } from '@vibe/ui/components/PrimaryButton';
import { pmApi } from '@/shared/lib/api';
import { ERROR_TEXT } from './colors';
import { useDraft } from './drafts';
import { appendSpoken } from './voice-audio';
import { VoiceButton } from './VoiceButton';

const SELECTED = 'outline outline-2 outline-offset-2 outline-brand';

/**
 * What Claude may not do in this project, written in plain words. The list
 * under it shows how the words were understood.
 */
export function RulesBox({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const key = ['pm-rules', projectId];
  const { data: saved, error: loadError } = useQuery({
    queryKey: key,
    queryFn: () => pmApi.rules(projectId),
  });
  const [open, setOpen] = useState(false);
  // What is being typed; `null` until it differs from what is saved.
  const [draft, setDraft] = useDraft<string | null>(`${projectId}:rules`, null);
  const [preset, setPreset] = useState<boolean | null>(null);
  const text = draft ?? saved?.text ?? '';
  const shared = preset ?? saved?.shared_repo ?? false;

  const save = useMutation({
    mutationFn: () => pmApi.saveRules(projectId, { text, shared_repo: shared }),
    onSuccess: (next) => {
      queryClient.setQueryData(key, next);
      setDraft(null);
      setPreset(null);
    },
  });

  const count = saved?.rules.length ?? 0;
  const error = (save.error ?? loadError) as Error | null;

  return (
    <section className="space-y-half rounded-sm border p-base">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex w-full items-center gap-half text-left text-sm text-high"
      >
        <ShieldCheckIcon size={18} className="text-brand" />
        <span className="font-medium">Rules</span>
        <span className="text-xs text-low">
          {count === 0 ? 'none for this project' : `${count} in force`}
          {open ? ' · hide' : ' · show'}
        </span>
      </button>

      {open && (
        <div className="space-y-2">
          <PrimaryButton
            variant={shared ? 'default' : 'secondary'}
            aria-pressed={shared}
            className={shared ? SELECTED : undefined}
            onClick={() => setPreset(!shared)}
          >
            Shared repo
          </PrimaryButton>
          <textarea
            aria-label="Your rules"
            placeholder="Your own rules in plain words, for example: never change the database folder."
            value={text}
            onChange={(e) => setDraft(e.target.value)}
            rows={3}
            className="w-full rounded-sm border bg-secondary px-base py-half text-sm text-high"
          />
          <VoiceButton
            onText={(spoken) => setDraft(appendSpoken(text, spoken))}
          />
          <PrimaryButton
            variant="default"
            disabled={save.isPending || (draft === null && preset === null)}
            onClick={() => save.mutate()}
          >
            {save.isPending ? 'Reading your rules…' : 'Save rules'}
          </PrimaryButton>
          {count > 0 && (
            <>
              <p className="text-xs text-low">Saved, as understood:</p>
              <ul className="list-disc space-y-half pl-[1.5em] text-sm text-high">
                {saved?.rules.map((rule) => (
                  <li key={rule.text}>
                    {rule.text}
                    {!rule.enforced && (
                      <span className="text-xs text-low">
                        {' '}
                        (asked of Claude, not enforced)
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className={`text-sm ${ERROR_TEXT}`}>
          {error.message}
        </p>
      )}
    </section>
  );
}
