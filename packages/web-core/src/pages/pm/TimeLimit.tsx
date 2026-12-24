import { useState } from 'react';
import { PrimaryButton } from '@vibe/ui/components/PrimaryButton';

const STORAGE_KEY = 'pm-time-limit';
const DEFAULT_MINUTES = 30;
/** Longest limit that can be typed. Matches the server. */
const MAX_MINUTES = 72 * 60;
const PRESETS = [
  { minutes: 10, label: '10 min' },
  { minutes: 30, label: '30 min' },
  { minutes: 60, label: '1 hour' },
  { minutes: 3 * 60, label: '3 hours' },
  { minutes: 8 * 60, label: '8 hours' },
];
const SELECTED = 'outline outline-2 outline-offset-2 outline-brand';

/** The chosen time limit in minutes, remembered between visits. */
export function useTimeLimit() {
  const [minutes, setMinutes] = useState(() => {
    const saved = Number(localStorage.getItem(STORAGE_KEY));
    return saved >= 1 && saved <= MAX_MINUTES ? saved : DEFAULT_MINUTES;
  });
  const choose = (next: number) => {
    const limited = Math.min(MAX_MINUTES, Math.max(1, Math.round(next)));
    setMinutes(limited);
    localStorage.setItem(STORAGE_KEY, String(limited));
  };
  return [minutes, choose] as const;
}

/** Buttons for how long a send may run, with a box to type any other time. */
export function TimeLimit({
  minutes,
  onChange,
}: {
  minutes: number;
  onChange: (minutes: number) => void;
}) {
  const isPreset = PRESETS.some((preset) => preset.minutes === minutes);
  const [typing, setTyping] = useState(!isPreset);
  const [hours, setHours] = useState(String(Math.floor(minutes / 60)));
  const [mins, setMins] = useState(String(minutes % 60));

  const type = (nextHours: string, nextMins: string) => {
    setHours(nextHours);
    setMins(nextMins);
    const total = Number(nextHours) * 60 + Number(nextMins);
    if (total >= 1) onChange(total);
  };

  const box = (label: string, value: string, set: (v: string) => void) => (
    <label className="flex items-center gap-half text-xs text-low">
      <input
        type="number"
        min={0}
        value={value}
        onChange={(event) => set(event.target.value)}
        className="w-16 rounded border bg-secondary px-half py-half text-normal"
      />
      {label}
    </label>
  );

  const shown = `${Math.floor(minutes / 60)} h ${minutes % 60} min`;

  return (
    <div className="space-y-1">
      <div
        className="flex flex-wrap items-center gap-base py-half pl-half"
        role="group"
        aria-label="Time limit"
      >
        <span className="text-xs text-low">Work for up to</span>
        {PRESETS.map((preset) => {
          const chosen = !typing && preset.minutes === minutes;
          return (
            <PrimaryButton
              key={preset.minutes}
              variant={chosen ? 'default' : 'secondary'}
              aria-pressed={chosen}
              className={chosen ? SELECTED : undefined}
              onClick={() => {
                setTyping(false);
                onChange(preset.minutes);
              }}
            >
              {preset.label}
            </PrimaryButton>
          );
        })}
        <PrimaryButton
          variant={typing ? 'default' : 'secondary'}
          aria-pressed={typing}
          className={typing ? SELECTED : undefined}
          onClick={() => {
            setHours(String(Math.floor(minutes / 60)));
            setMins(String(minutes % 60));
            setTyping(true);
          }}
        >
          Other
        </PrimaryButton>
      </div>
      {typing && (
        <div className="flex flex-wrap items-center gap-base pl-half">
          {box('hours', hours, (value) => type(value, mins))}
          {box('minutes', mins, (value) => type(hours, value))}
          <span className="text-xs text-low">Limit: {shown}</span>
        </div>
      )}
    </div>
  );
}
