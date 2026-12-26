// Reads the choices block at the end of a simple answer, so the page can show
// buttons for it. The format is asked for by the server (REPLY_FORMAT).

// `more` is a longer explanation, shown only when asked for.
import { splitAttached } from './attached';

export type Choice =
  | { kind: 'ask'; question: string; yes: string; no: string; more?: string }
  | {
      kind: 'pick';
      question: string;
      options: string[];
      /** By the option's position. */
      more: Record<number, string>;
    }
  | { kind: 'task'; question: string; more?: string };

/**
 * Splits an answer into its text and its choices. Lines that do not fit the
 * format stay in the text, so nothing Claude wrote is lost.
 */
export function parseChoices(body: string): {
  text: string;
  choices: Choice[];
} {
  const [before, ...rest] = body.split(/^\[\[CHOICES\]\][ \t]*\r?$/m);
  const choices: Choice[] = [];
  const other: string[] = [];
  for (const line of rest.join('\n').split('\n')) {
    const match = line
      .trim()
      .match(/^(ASK|YES|NO|PICK|OPTION|TASK|MORE):\s*(.+)$/);
    const last = choices[choices.length - 1];
    if (!match) {
      if (line.trim()) other.push(line.trim());
      continue;
    }
    const [, tag, value] = match;
    if (tag === 'ASK') {
      choices.push({ kind: 'ask', question: value, yes: '', no: '' });
    } else if (tag === 'PICK') {
      choices.push({ kind: 'pick', question: value, options: [], more: {} });
    } else if (tag === 'TASK') {
      choices.push({ kind: 'task', question: value });
    } else if (tag === 'YES' && last?.kind === 'ask') {
      last.yes = value;
    } else if (tag === 'NO' && last?.kind === 'ask') {
      last.no = value;
    } else if (tag === 'OPTION' && last?.kind === 'pick') {
      last.options.push(value);
    } else if (tag === 'MORE' && last?.kind === 'pick' && last.options.length) {
      last.more[last.options.length - 1] = value;
    } else if (tag === 'MORE' && last && last.kind !== 'pick') {
      last.more = value;
    } else {
      other.push(line.trim());
    }
  }
  const text = [before.trim(), ...other].filter(Boolean).join('\n');
  return { text, choices };
}

/** A, B, C for the options of one choice. */
export function optionLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

/**
 * The message an answer is saved and sent as. It repeats the question, so it
 * still makes sense in a new conversation.
 */
export function answerMessage(
  question: string,
  answer: string,
  replyFilename: string
): string {
  return `My answer to: ${question}\n${answer}\n(asked in ${replyFilename})`;
}

/** The answer already saved for a question, or `null`. */
export function findAnswer(
  bodies: string[],
  question: string,
  replyFilename: string
): string | null {
  const start = `My answer to: ${question}\n`;
  const end = `\n(asked in ${replyFilename})`;
  for (const body of bodies) {
    // Files added to the answer are named after it.
    const clean = splitAttached(body.replace(/\r\n/g, '\n')).text;
    if (clean.startsWith(start) && clean.endsWith(end)) {
      return clean.slice(start.length, -end.length);
    }
  }
  return null;
}
