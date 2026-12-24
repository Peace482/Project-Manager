import { FileIcon, XIcon } from '@phosphor-icons/react';
import { fileKind, shortName } from './attached';

/** Added files: pictures shown, sound and video playable, the rest linked. */
export function AttachedFiles({
  projectId,
  files,
  onRemove,
}: {
  projectId: string;
  files: string[];
  /** Given while the message is being written. */
  onRemove?: (path: string) => void;
}) {
  if (files.length === 0) return null;
  return (
    <ul className="flex flex-wrap items-start gap-base pt-half">
      {files.map((path) => {
        const name = shortName(path);
        const url = `/api/pm/projects/${projectId}/files/${encodeURIComponent(
          path.slice(path.lastIndexOf('/') + 1)
        )}`;
        const kind = fileKind(path);
        return (
          <li key={path} className="flex items-start gap-half">
            {kind === 'image' && (
              <a href={url} target="_blank" rel="noreferrer" title={name}>
                <img
                  src={url}
                  alt={name}
                  className={`rounded-sm border object-contain ${
                    onRemove ? 'max-h-24' : 'max-h-64'
                  } max-w-full`}
                />
              </a>
            )}
            {kind === 'audio' && <audio controls src={url} title={name} />}
            {kind === 'video' && (
              <video controls src={url} title={name} className="max-h-64" />
            )}
            {kind === 'other' && (
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-half rounded-sm border p-half text-sm text-high"
              >
                <FileIcon size={18} className="text-brand" />
                {name}
              </a>
            )}
            {onRemove && (
              <button
                type="button"
                aria-label={`Remove ${name}`}
                title="Remove"
                onClick={() => onRemove(path)}
                className="text-low hover:text-brand"
              >
                <XIcon size={16} weight="bold" />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
