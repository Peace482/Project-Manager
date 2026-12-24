import { useRef, useState } from 'react';
import { ERROR_TEXT } from './colors';
import {
  ownFileName,
  playSound,
  saveChoice,
  savedChoice,
  saveOwnFile,
  SOUND_CHOICES,
  type SoundChoice,
} from './finish-sound';

/** Picks the sound for a finished send, and plays it so it can be heard. */
export function FinishSoundPicker() {
  const [choice, setChoice] = useState<SoundChoice>(savedChoice);
  const [fileName, setFileName] = useState(ownFileName);
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const preview = (next: SoundChoice) => {
    setError(null);
    playSound(next).catch(() =>
      setError('That file cannot be played. Try an MP3, WAV or MP4.')
    );
  };

  const choose = (next: SoundChoice) => {
    setChoice(next);
    saveChoice(next);
    if (next === 'own' && !fileName) fileInput.current?.click();
    else preview(next);
  };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    try {
      await saveOwnFile(file);
      setFileName(file.name);
      preview('own');
    } catch {
      setError('Could not keep that file.');
    }
  };

  return (
    <div className="space-y-half text-xs text-low">
      <div className="flex flex-wrap items-center gap-base">
        <label className="flex items-center gap-half">
          Sound when done
          <select
            value={choice}
            onChange={(event) => choose(event.target.value as SoundChoice)}
            className="rounded-sm border bg-secondary px-half py-half text-high"
          >
            {SOUND_CHOICES.map((one) => (
              <option key={one.value} value={one.value}>
                {one.label}
              </option>
            ))}
          </select>
        </label>
        {choice !== 'off' && (
          <button
            type="button"
            className="text-brand underline"
            onClick={() => preview(choice)}
          >
            Play it
          </button>
        )}
        {choice === 'own' && (
          <button
            type="button"
            className="text-brand underline"
            onClick={() => fileInput.current?.click()}
          >
            {fileName ? `Change file (${fileName})` : 'Choose a file'}
          </button>
        )}
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="audio/*,video/*"
        className="hidden"
        onChange={(event) => {
          void upload(event.target.files?.[0]);
          event.target.value = '';
        }}
      />
      {error && (
        <p role="alert" className={ERROR_TEXT}>
          {error}
        </p>
      )}
    </div>
  );
}
