import { useState } from 'react';
import { pmApi } from '@/shared/lib/api';
import { AttachButton } from './AttachButton';
import { AttachedFiles } from './AttachedFiles';
import { ERROR_TEXT } from './colors';
import { appendSpoken } from './voice-audio';
import { VoiceButton } from './VoiceButton';

/**
 * A box to write in like the inbox: type, talk, paste pictures or add files.
 * The words and files are kept by whoever uses it.
 */
export function MessageBox({
  projectId,
  label,
  text,
  onText,
  files,
  onFiles,
}: {
  projectId: string;
  label: string;
  text: string;
  onText: (update: (current: string) => string) => void;
  files: string[];
  onFiles: (update: (current: string[]) => string[]) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const add = async (added: File[]) => {
    setAdding(true);
    setError(null);
    try {
      for (const file of added) {
        const { path } = await pmApi.attachFile(projectId, file);
        onFiles((current) => [...current, path]);
      }
    } catch (err) {
      setError((err as Error).message || 'Could not add the file.');
    }
    setAdding(false);
  };

  return (
    <div className="space-y-half">
      <textarea
        aria-label={label}
        placeholder={label}
        value={text}
        onChange={(e) => {
          const next = e.target.value;
          onText(() => next);
        }}
        // A copied picture or screenshot is added as a file.
        onPaste={(e) => {
          const pasted = Array.from(e.clipboardData.files);
          if (pasted.length === 0 || e.clipboardData.getData('text/plain')) {
            return;
          }
          e.preventDefault();
          void add(pasted);
        }}
        rows={3}
        className="w-full rounded-sm border bg-secondary px-base py-half text-sm text-high"
      />
      <VoiceButton
        onText={(spoken) => onText((current) => appendSpoken(current, spoken))}
      />
      <AttachedFiles
        projectId={projectId}
        files={files}
        onRemove={(path) =>
          onFiles((current) => current.filter((one) => one !== path))
        }
      />
      <AttachButton busy={adding} onFiles={(added) => void add(added)} />
      {error && (
        <p role="alert" className={`text-sm ${ERROR_TEXT}`}>
          {error}
        </p>
      )}
    </div>
  );
}
