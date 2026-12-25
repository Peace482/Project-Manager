import { useEffect, useRef, useState } from 'react';
import { FileAudioIcon } from '@phosphor-icons/react';
import { PrimaryButton } from '@vibe/ui/components/PrimaryButton';
import { pmApi } from '@/shared/lib/api';
import { fileToText, SOUND_FILES } from './audio-file';
import { ERROR_TEXT } from './colors';

/**
 * Picks a sound file and puts the words said in it into the message box. The
 * file is turned into words on this PC and is not saved or sent anywhere else.
 */
export function SoundFileButton({
  onText,
}: {
  onText: (text: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Words for a project left behind are not put into another one's box.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const read = async (file: File) => {
    setError(null);
    setBusy('Turning the file into words…');
    try {
      const text = await fileToText(file, pmApi.transcribe, (done, total) => {
        if (total > 1) {
          setBusy(`Turning part ${done + 1} of ${total} into words…`);
        }
      });
      if (!mounted.current) return;
      if (text) onText(text);
      else setError(`No words were heard in ${file.name}.`);
    } catch (err) {
      if (!mounted.current) return;
      setError(`Could not use ${file.name}: ${(err as Error).message}`);
    }
    setBusy(null);
  };

  return (
    <div className="space-y-half">
      <PrimaryButton
        variant="secondary"
        onClick={() => input.current?.click()}
        disabled={busy !== null}
      >
        <FileAudioIcon weight="bold" />
        Sound file to words
      </PrimaryButton>
      <input
        ref={input}
        type="file"
        accept={SOUND_FILES}
        aria-label="Sound file to words"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void read(file);
        }}
      />
      {busy && <p className="text-sm text-low">{busy}</p>}
      {error && (
        <p role="alert" className={`text-sm ${ERROR_TEXT}`}>
          {error}
        </p>
      )}
    </div>
  );
}
