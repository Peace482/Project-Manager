/** A project's pm/STATUS.md, sorted into what the side panel shows. */
export type StatusSections = {
  /** What the project is and can do today. Nothing to act on. */
  now: string[];
  /** Each thing in it, with what it does in plain words. */
  features: { name: string; about: string }[];
  open: string[];
  /** Big plans for after the next steps. Not counted in the percent. */
  later: string[];
  done: string[];
};

/** A checklist line in plain words: no date note and no link addresses. */
export function plain(item: string): string {
  return item
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*/g, '')
    .replace(/\s*\([^()]*\d{4}-\d\d-\d\d[^()]*\)\s*$/, '')
    .trim();
}

export function statusSections(markdown: string): StatusSections {
  const found: StatusSections = {
    now: [],
    features: [],
    open: [],
    later: [],
    done: [],
  };
  // The depth of the heading being read under, or 0.
  let now = 0;
  let features = 0;
  let later = 0;
  // Either kind of line ending: Windows ones must not hide every box.
  for (const line of markdown.split(/\r?\n/)) {
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      const depth = heading[1].length;
      const title = heading[2];
      if (/^later\b/i.test(title)) later = depth;
      else if (depth <= later) later = 0;
      if (/what you can do/i.test(title)) now = depth;
      else if (depth <= now) now = 0;
      if (/^features\b/i.test(title)) features = depth;
      else if (depth <= features) features = 0;
      continue;
    }
    const item = line.match(/^\s*-\s+(?:\[([ xX])\]\s+)?(.*)$/);
    const text = plain(item ? item[2] : line);
    if (!text) continue;
    if (later) {
      found.later.push(text);
    } else if (item?.[1]) {
      // A box is something to do or done, wherever it was written.
      (item[1] === ' ' ? found.open : found.done).push(text);
    } else if (features) {
      const named = text.match(/^([^:]{1,60}):\s+(.*)$/);
      if (named) found.features.push({ name: named[1], about: named[2] });
      else found.features.push({ name: text, about: '' });
    } else if (now) {
      found.now.push(text);
    }
  }
  return found;
}
