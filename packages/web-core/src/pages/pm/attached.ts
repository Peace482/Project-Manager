// Files added to a message are named in it, one line each, so Claude can read
// them. The page shows the files themselves in place of those lines.

const LINE = /^Attached file: (pm\/inbox\/files\/[^\s/\\]+)\s*$/;

/** A saved message as its words and the files named in it. */
export function splitAttached(body: string): {
  text: string;
  files: string[];
} {
  const files: string[] = [];
  const words = body.split(/\r?\n/).filter((line) => {
    const match = line.match(LINE);
    if (match) files.push(match[1]);
    return !match;
  });
  return { text: words.join('\n').trim(), files };
}

/** The message to save: the words, then a line for each file. */
export function withAttached(text: string, files: string[]): string {
  return [text.trim(), ...files.map((path) => `Attached file: ${path}`)]
    .filter(Boolean)
    .join('\n');
}

export type FileKind = 'image' | 'audio' | 'video' | 'other';

export function fileKind(path: string): FileKind {
  const ending = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  if (['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ending)) return 'image';
  if (['mp3', 'wav', 'm4a', 'ogg'].includes(ending)) return 'audio';
  return ending === 'mp4' ? 'video' : 'other';
}

/** The file's own name, without the folder and the date added when saving. */
export function shortName(path: string): string {
  const name = path.slice(path.lastIndexOf('/') + 1);
  return name.replace(/^\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d_\d+_/, '');
}
