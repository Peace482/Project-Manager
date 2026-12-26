import type { MediaOption, OptionSet } from 'shared/types';

export const optionsKey = (projectId: string) => ['pm-options', projectId];

/** What picking one option says. */
export function pickAnswer(
  set: Pick<OptionSet, 'folder' | 'options'>,
  option: MediaOption
): string {
  const letter = String.fromCharCode(65 + set.options.indexOf(option));
  return `I choose ${letter}: ${option.description}\nBuild option ${option.number} from pm/options/${set.folder}. Only that one, then stop.`;
}

/** The owner's own words, with what the letters stand for. */
export function ownAnswer(
  set: Pick<OptionSet, 'folder' | 'options'>,
  note: string
): string {
  const letters = set.options
    .map(
      (option, index) =>
        `${String.fromCharCode(65 + index)} is ${option.file ?? `number ${option.number}`}`
    )
    .join(', ');
  return `My own answer: ${note.trim()}\n(About the choices in pm/options/${set.folder}: ${letters}.)`;
}

/** How a choice's file is shown: a picture, a player or nothing. */
export function optionKind(
  option: Pick<MediaOption, 'file'>
): 'image' | 'audio' | 'none' {
  if (!option.file) return 'none';
  return /\.(wav|mp3|ogg|m4a)$/i.test(option.file) ? 'audio' : 'image';
}

/** Where the page loads a choice's file from. */
export function optionFileUrl(
  projectId: string,
  set: Pick<OptionSet, 'folder'>,
  file: string
): string {
  return `/api/pm/projects/${projectId}/options/${encodeURIComponent(
    set.folder
  )}/${encodeURIComponent(file)}`;
}

type Entry = {
  replies: { filename: string; saved: string | null }[];
  reply: { running: boolean };
};

/**
 * Which answer each set of choices belongs under: the first one saved after
 * the set was made. A set nothing has answered since goes under the newest
 * answer, unless a send is still running and its answer is on the way.
 */
export function setsByReply(
  entries: Entry[],
  sets: OptionSet[]
): Map<string, OptionSet[]> {
  const replies = entries
    .flatMap((entry) => entry.replies)
    .map((reply) => ({
      filename: reply.filename,
      at: Date.parse(reply.saved ?? ''),
    }))
    .filter((reply) => !Number.isNaN(reply.at))
    .sort((a, b) => a.at - b.at);
  const running = entries.some((entry) => entry.reply.running);
  const found = new Map<string, OptionSet[]>();
  for (const set of sets) {
    const made = Date.parse(set.made);
    const reply =
      replies.find((one) => one.at >= made) ??
      (running ? undefined : replies[replies.length - 1]);
    if (!reply) continue;
    found.set(reply.filename, [...(found.get(reply.filename) ?? []), set]);
  }
  return found;
}
