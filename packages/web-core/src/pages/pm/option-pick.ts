import type { MediaOption, OptionSet } from 'shared/types';

/** The message a pick sends. */
export function pickMessage(folder: string, number: number): string {
  return `Build option ${number} from pm/options/${folder}. Only that one, then stop.`;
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
