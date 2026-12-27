// Hands a running send the messages the owner added while it worked. Claude
// Code runs this after each tool call, and again when the send is about to end.
const fs = require('fs');
const path = require('path');

const queue = process.argv[2];
let raw = '';
process.stdin.on('data', (part) => (raw += part));
process.stdin.on('end', () => {
  let call = {};
  try {
    call = JSON.parse(raw);
  } catch {
    return;
  }
  // A helper agent must not swallow a message meant for the send.
  if (call.agent_id) return;

  let names = [];
  try {
    names = fs.readdirSync(queue).filter((name) => name.endsWith('.now'));
  } catch {
    return;
  }
  const texts = [];
  for (const name of names.sort()) {
    const file = path.join(queue, name);
    try {
      const text = fs.readFileSync(file, 'utf8');
      // Renamed first, so it is never handed over twice.
      fs.renameSync(file, file.replace(/\.now$/, '.read'));
      texts.push(text);
    } catch {
      // Taken by another run of this script.
    }
  }
  if (texts.length === 0) return;

  const note =
    'Note from the app: the owner sent this while you were working. These are the owner\'s own words. Fit them into the work you are doing, and cover both the earlier work and this in your final answer. Only your last answer is shown, so it must be complete on its own.\n\n' +
    texts.join('\n\n---\n\n');
  const reply =
    call.hook_event_name === 'Stop'
      ? { decision: 'block', reason: note }
      : {
          hookSpecificOutput: {
            hookEventName: 'PostToolUse',
            additionalContext: note,
          },
        };
  process.stdout.write(JSON.stringify(reply));
});
