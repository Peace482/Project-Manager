import { type ReactNode, useRef, useState } from 'react';
import { PrimaryButton } from '@vibe/ui/components/PrimaryButton';

/** A titled place to paste, drop or choose pictures. */
export function PictureBox({
  title,
  hint,
  onFiles,
  children,
}: {
  title: string;
  hint: string;
  onFiles: (files: File[]) => void;
  /** The pictures added so far. */
  children: ReactNode;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const add = (files: FileList) => {
    const pictures = Array.from(files).filter((file) =>
      file.type.startsWith('image/')
    );
    if (pictures.length > 0) onFiles(pictures);
  };

  return (
    <div
      role="group"
      aria-label={title}
      // Focusable, so a click then Ctrl+V pastes into this box.
      tabIndex={0}
      onPaste={(e) => {
        e.preventDefault();
        add(e.clipboardData.files);
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        add(e.dataTransfer.files);
      }}
      className={`space-y-half rounded-sm border border-dashed p-half focus:border-brand ${
        over ? 'border-brand bg-secondary' : ''
      }`}
    >
      <p className="text-sm font-medium text-high">{title}</p>
      <p className="text-xs text-low">
        {hint} Click here and paste, or drop pictures.
      </p>
      {children}
      <PrimaryButton variant="tertiary" onClick={() => input.current?.click()}>
        Choose pictures
      </PrimaryButton>
      <input
        ref={input}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/gif"
        aria-label={`Choose pictures: ${title}`}
        className="hidden"
        onChange={(e) => {
          if (e.target.files) add(e.target.files);
          e.target.value = '';
        }}
      />
    </div>
  );
}
