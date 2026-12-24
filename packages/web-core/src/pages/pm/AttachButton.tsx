import { useRef } from 'react';
import { PaperclipIcon } from '@phosphor-icons/react';
import { PrimaryButton } from '@vibe/ui/components/PrimaryButton';

/** Picks files of any kind to add to the message. */
export function AttachButton({
  busy,
  onFiles,
}: {
  busy: boolean;
  onFiles: (files: File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <PrimaryButton
        variant="secondary"
        onClick={() => input.current?.click()}
        disabled={busy}
      >
        <PaperclipIcon weight="bold" />
        {busy ? 'Adding…' : 'Add files'}
      </PrimaryButton>
      <input
        ref={input}
        type="file"
        multiple
        className="hidden"
        onChange={(event) => {
          onFiles(Array.from(event.target.files ?? []));
          event.target.value = '';
        }}
      />
    </>
  );
}
