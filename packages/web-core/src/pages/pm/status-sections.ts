/** A project's pm/STATUS.md, sorted into what the side panel shows. */
export type StatusSections = {
  now: string[];
  open: string[];
  /** Big plans for after the next steps. Not counted in the percent. */
  later: string[];
  done: string[];
};

/** A checklist line in plain words: no date note and no link addresses. */
export function plain(item: string): string {
  return item
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s*\([^()]*\d{4}-\d\d-\d\d[^()]*\)\s*$/, '')
    .trim();
}

export function statusSections(markdown: string): StatusSections {
  const found: StatusSections = { now: [], open: [], later: [], done: [] };
  let inNow = false;
  // The depth of the "Later" heading while under it.
  let later = 0;
  // Either kind of line ending: Windows ones must not hide every box.
  for (const line of markdown.split(/\r?\n/)) {
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      const depth = heading[1].length;
      if (/^later\b/i.test(heading[2])) later = depth;
      else if (depth <= later) later = 0;
      inNow = /what you can do/i.test(heading[2]);
      continue;
    }
    const item = line.match(/^\s*-\s+(?:\[([ xX])\]\s+)?(.*)$/);
    if (later) {
      if (item) found.later.push(plain(item[2]));
      else if (line.trim()) found.later.push(plain(line));
    } else if (inNow) {
      if (line.trim()) found.now.push(plain(item ? item[2] : line));
    } else if (item?.[1]) {
      (item[1] === ' ' ? found.open : found.done).push(plain(item[2]));
    }
  }
  return found;
}
