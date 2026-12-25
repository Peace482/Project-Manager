import { useState } from 'react';
import { PrimaryButton } from '@vibe/ui/components/PrimaryButton';
import { soundMessage } from './sound-options';

/** Asks Claude for five sounds from Roblox Studio to choose between. */
export function SoundOptions({
  disabled,
  onSend,
}: {
  disabled: boolean;
  onSend: (message: string) => Promise<unknown>;
}) {
  const [open, setOpen] = useState(false);
  const [purpose, setPurpose] = useState('');

  const ask = async () => {
    if (!purpose.trim() || disabled) return;
    try {
      await onSend(soundMessage(purpose, new Date()));
      setPurpose('');
      setOpen(false);
    } catch {
      // The page says why it was not sent; the words stay here.
    }
  };

  return (
    <div className="space-y-half">
      <PrimaryButton
        variant="secondary"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
      >
        Sound options
      </PrimaryButton>
      {open && (
        <div className="space-y-half rounded-sm border p-base">
          <input
            aria-label="What is the sound for?"
            placeholder="What is the sound for? e.g. sword hit on armor"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void ask();
            }}
            className="w-full rounded-sm border bg-secondary px-base py-half text-sm text-high"
          />
          <p className="text-xs text-low">
            Sends a message asking Claude to find 5 free sound effects with
            Roblox Studio, which needs to be open.
          </p>
          <PrimaryButton
            variant="default"
            disabled={disabled || !purpose.trim()}
            onClick={() => void ask()}
          >
            Find sounds
          </PrimaryButton>
        </div>
      )}
    </div>
  );
}
