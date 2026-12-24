// Enforces one project's rules during a send. The app writes a copy of this,
// with CONFIG filled in, outside the project folder. It runs two ways:
//   as Claude Code's PreToolUse hook (the tool call arrives on stdin), and
//   as a Git hook (`--git <name> ...`), which also catches git run by scripts.
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

// CONFIG: { project, rules: [...], log }
/*CONFIG*/

const slash = (p) => String(p).replace(/\\/g, '/');
const fold = (p) => (process.platform === 'win32' ? p.toLowerCase() : p);
const rulesOf = (kind) => CONFIG.rules.filter((rule) => rule.kind === kind);

/** A pattern with `*` wildcards, matched anywhere, ignoring case. */
function wildcard(pattern, whole) {
  const body = pattern
    .trim()
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(whole ? `^${body}$` : body, 'i');
}

/** True when a path, relative or full, is one a rule protects. */
function protectedBy(file) {
  const full = '/' + slash(file).replace(/^\.\//, '').replace(/^\/+/, '');
  for (const rule of rulesOf('edit_paths')) {
    for (const raw of rule.paths) {
      // `**/x` means x at any depth, the top included.
      const pattern = slash(raw).replace(/^(\*\*\/)+/, '').replace(/\/\*\*?$/, '').replace(/\/$/, '').replace(/^\//, '');
      if (!pattern) continue;
      if (pattern.includes('*')) {
        const last = full.slice(full.lastIndexOf('/') + 1);
        if (wildcard(pattern, true).test(last) || wildcard('/' + pattern).test(full)) return raw;
      } else if (fold(full).includes(fold(`/${pattern}/`)) || fold(full).endsWith(fold(`/${pattern}`))) {
        return raw;
      }
    }
  }
  return null;
}

class Blocked extends Error {}

function block(why, instead) {
  throw new Blocked(`Blocked: ${why} ${instead}`);
}

const BRANCH_ADVICE = 'Commit on a branch named claude/<short-topic> and tell the user.';

function checkPushTarget(branch) {
  for (const rule of rulesOf('push')) {
    if (rule.branches.length === 0) {
      block(
        rule.unless_said
          ? `this project only allows pushing when the message says "${rule.unless_said}".`
          : 'pushing is not allowed in this project.',
        'Leave the work committed on this PC and tell the user.'
      );
    }
    if (branch === '*' || rule.branches.includes(branch)) {
      block(
        `pushing to ${branch === '*' ? rule.branches.join(' or ') : branch} is not allowed in this project.`,
        BRANCH_ADVICE
      );
    }
  }
}

function checkForce() {
  if (rulesOf('force_push').length > 0) {
    block('force-pushing is not allowed in this project.', 'Add a new commit instead and tell the user.');
  }
}

function checkCommitOn(branch) {
  for (const rule of rulesOf('commit')) {
    if (rule.branches.includes(branch)) {
      block(`committing on ${branch} is not allowed in this project.`, BRANCH_ADVICE);
    }
  }
}

function checkEdit(file) {
  const rule = protectedBy(file);
  if (rule) {
    block(`changing ${rule} is not allowed in this project.`, 'Leave it as it is and tell the user what needs changing.');
  }
}

function git(dir, args, env) {
  try {
    return execFileSync('git', ['-C', dir, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      env: env || process.env,
      windowsHide: true,
    }).trim();
  } catch {
    return null;
  }
}

const branchOf = (dir) => git(dir, ['symbolic-ref', '--short', '-q', 'HEAD']);

// ---------------------------------------------------------------- commands ---

/** A command line as a list of simple commands, each a list of words. */
function commands(line) {
  const all = [];
  let words = [];
  let word = '';
  let has = false;
  let quote = '';
  const endWord = () => {
    if (has) words.push(word);
    word = '';
    has = false;
  };
  const endCommand = () => {
    endWord();
    if (words.length) all.push(words);
    words = [];
  };
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === quote) quote = '';
      else if (c === '\\' && quote === '"' && '"\\$`'.includes(line[i + 1])) word += line[++i];
      else word += c;
    } else if (c === '"' || c === "'") {
      quote = c;
      has = true;
    } else if (c === ' ' || c === '\t') {
      endWord();
    } else if (';\n\r|&(){}`'.includes(c)) {
      endCommand();
    } else {
      word += c;
      has = true;
    }
  }
  endCommand();
  return all;
}

const programName = (word) => slash(word).split('/').pop().toLowerCase().replace(/\.(exe|cmd)$/, '');

const SHELLS = ['bash', 'sh', 'zsh', 'cmd', 'powershell', 'pwsh'];
const COMMITTING = ['commit', 'merge', 'cherry-pick', 'revert', 'am', 'rebase', 'commit-tree'];
const WRITERS = /(^|\s)(rm|del|erase|mv|move|cp|copy|tee|touch|mkdir|rmdir|truncate|install|ln|sed|Remove-Item|Set-Content|Add-Content|Out-File|New-Item|Move-Item|Copy-Item|Clear-Content|Rename-Item|ri|sc|ni)(\s|$)|>/i;

/** Where `git <words>` would run and what it asks for. */
function parseGit(words, dir) {
  let i = 0;
  while (i < words.length && words[i].startsWith('-')) {
    if (words[i] === '-C') dir = path.resolve(dir, words[++i] || '.');
    else if (words[i] === '-c' || words[i] === '--git-dir' || words[i] === '--work-tree') i++;
    i++;
  }
  return { dir, verb: words[i], rest: words.slice(i + 1) };
}

/** The branches a push would update; `*` when it could be any of them. */
function pushTargets(rest, current) {
  const takesValue = ['-o', '--push-option', '--repo', '--receive-pack', '--exec'];
  const plain = [];
  let force = false;
  let everything = false;
  let tagsOnly = false;
  for (let i = 0; i < rest.length; i++) {
    const word = rest[i];
    if (takesValue.includes(word)) i++;
    else if (/^--force(-with-lease|-if-includes)?(=.*)?$/.test(word) || /^-[a-zA-Z]*f[a-zA-Z]*$/.test(word)) force = true;
    else if (word === '--mirror') force = everything = true;
    else if (word === '--all' || word === '--branches') everything = true;
    else if (word === '--tags') tagsOnly = true;
    else if (!word.startsWith('-')) plain.push(word);
  }
  const specs = plain.slice(1);
  let targets = specs.map((spec) => {
    if (spec.startsWith('+')) force = true;
    const clean = spec.replace(/^\+/, '');
    const to = clean.includes(':') ? clean.slice(clean.indexOf(':') + 1) : clean;
    const name = to.replace(/^refs\/heads\//, '');
    return name === 'HEAD' || name === '@' ? current : name.includes('*') ? '*' : name;
  });
  if (everything) targets = ['*'];
  else if (specs.length === 0 && !tagsOnly) targets = [current];
  return { targets: targets.length ? targets : [''], force };
}

function checkCommandLine(line, startDir, depth) {
  let dir = startDir;
  // The branch each folder will be on after the commands before this one.
  const switched = new Map();
  const current = (where) => switched.get(where) ?? branchOf(where) ?? '';
  // Changing what enforces the rules; only reading it is fine.
  const tampering = [
    /--no-verify/i,
    /\.project-manager/i,
    /core\.hookspath\s*=/i,
    /\bconfig\b(?![^;&|\n]*--get)[^;&|\n]*core\.hookspath/i,
    /\b(unset|export|set|unsetenv)\s+["']?GIT_CONFIG/i,
    /(\$env:|env:\\?|\s-u\s+|^)GIT_CONFIG/im,
    /GIT_CONFIG_\w+\s*=/i,
  ];
  if (tampering.some((pattern) => pattern.test(line))) {
    block('that command could switch this project’s rules off.', 'Run it without that part.');
  }
  for (const words of commands(line)) {
    const text = words.join(' ');
    for (const rule of rulesOf('command')) {
      if (wildcard(rule.pattern).test(text)) {
        block(`commands matching "${rule.pattern}" are not allowed in this project.`, 'Do it another way, or tell the user.');
      }
    }
    if (WRITERS.test(text)) words.forEach((word) => checkEdit(word.replace(/^\d?>+/, '')));
    const name = programName(words[0]);
    if (name === 'cd' || name === 'pushd' || name === 'set-location') {
      const to = words.slice(1).find((w) => !w.startsWith('-') && w !== '/d');
      if (to) dir = path.resolve(dir, to.replace(/^\/([a-zA-Z])\//, '$1:/'));
      continue;
    }
    if (SHELLS.includes(name) && depth < 3) {
      const at = words.findIndex((w) => /^(-l?c|\/c|-command)$/i.test(w));
      if (at > 0) checkCommandLine(words.slice(at + 1).join(' '), dir, depth + 1);
    }
    const start = words.findIndex((w) => programName(w) === 'git');
    if (start < 0) continue;
    const call = parseGit(words.slice(start + 1), dir);
    const { verb, rest } = call;
    if (verb === 'checkout' || verb === 'switch') {
      const made = rest.findIndex((w) => ['-b', '-B', '-c', '-C', '--orphan'].includes(w));
      const named = made >= 0 ? rest[made + 1] : rest.find((w) => !w.startsWith('-'));
      if (named && (made >= 0 || git(call.dir, ['rev-parse', '--verify', '-q', `refs/heads/${named}`]))) {
        switched.set(call.dir, named);
      }
    } else if (verb === 'push') {
      const { targets, force } = pushTargets(rest, current(call.dir));
      if (force) checkForce();
      targets.forEach(checkPushTarget);
    } else if (COMMITTING.includes(verb) && !rest.includes('--abort')) {
      if (verb === 'commit' && rest.some((w) => /^-[a-zA-Z]*n[a-zA-Z]*$/.test(w))) {
        block('skipping Git’s checks is not allowed in this project.', 'Commit without -n.');
      }
      checkCommitOn(current(call.dir));
    } else if (verb === 'update-ref' || (verb === 'branch' && rest.some((w) => /^(-f|--force|-M|-D|-d)$/.test(w)))) {
      rest.forEach((w) => checkCommitOn(w.replace(/^refs\/heads\//, '')));
    } else if (verb === 'rm' || verb === 'mv') {
      rest.forEach(checkEdit);
    }
  }
}

function checkTool(input) {
  const tool = input.tool_name || '';
  const args = input.tool_input || {};
  const dir = input.cwd || CONFIG.project;
  const file = args.file_path || args.notebook_path;
  if (file && !['Read', 'Glob', 'Grep'].includes(tool)) {
    const full = slash(path.resolve(dir, file));
    if (/\/\.project-manager\/|\/\.claude\/settings[^/]*\.json$/i.test(full)) {
      block('that file controls this project’s rules.', 'Leave it alone.');
    }
    // Only the part inside the folder counts, so a parent folder's name cannot match.
    const inside = slash(path.relative(dir, full));
    checkEdit(inside.startsWith('..') ? full : inside);
  }
  if (typeof args.command === 'string') checkCommandLine(args.command, dir, 0);
}

// ---------------------------------------------------------------- git hooks ---

const readStdin = () => {
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
};

/** The repository's own settings, without the ones this send adds. */
function plainEnv() {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^GIT_CONFIG_(COUNT|KEY_|VALUE_)/.test(key)) delete env[key];
  }
  return env;
}

const commonDir = (dir) => {
  const found = git(dir, ['rev-parse', '--git-common-dir']);
  if (!found) return null;
  try {
    return fold(fs.realpathSync.native(path.resolve(dir, found)));
  } catch {
    return null;
  }
};

function gitHook(name, args) {
  const dir = process.cwd();
  const input = name === 'pre-push' || name === 'post-rewrite' ? readStdin() : '';
  const mine = commonDir(CONFIG.project);
  if (mine && commonDir(dir) === mine) {
    if (name === 'pre-commit' || name === 'pre-merge-commit') {
      checkCommitOn(branchOf(dir) ?? '');
      (git(dir, ['diff', '--cached', '--name-only', '--no-renames']) || '')
        .split('\n')
        .filter(Boolean)
        .forEach(checkEdit);
    } else if (name === 'pre-push') {
      for (const line of input.split('\n').filter(Boolean)) {
        const [, local, ref, remote] = line.split(' ');
        const gone = /^0+$/.test(local);
        const fresh = /^0+$/.test(remote);
        if (!fresh && !gone && git(dir, ['merge-base', '--is-ancestor', remote, local]) === null) checkForce();
        checkPushTarget(ref.replace(/^refs\/heads\//, ''));
      }
    }
  }
  // Then whatever hook the repository has of its own.
  const env = plainEnv();
  const own = git(dir, ['rev-parse', '--git-path', `hooks/${name}`], env);
  const file = own && path.resolve(dir, own);
  if (file && fs.existsSync(file)) {
    const done = spawnSync('sh', [slash(file), ...args], { input: input || undefined, stdio: [input ? 'pipe' : 'inherit', 'inherit', 'inherit'], env, windowsHide: true });
    process.exitCode = done.status ?? 0;
  }
}

// --------------------------------------------------------------------- run ---

try {
  if (process.argv[2] === '--git') {
    gitHook(process.argv[3], process.argv.slice(4));
  } else {
    checkTool(JSON.parse(readStdin()));
  }
} catch (error) {
  const known = error instanceof Blocked;
  const message = known
    ? error.message
    : `Blocked: this project's rules could not be checked (${error.message}). Tell the user.`;
  try {
    fs.appendFileSync(CONFIG.log, message.replace(/\s+/g, ' ') + '\n');
  } catch {
    // The refusal below still stands.
  }
  process.stderr.write(message + '\n');
  // 2 is how a PreToolUse hook refuses; Git takes any non-zero code.
  process.exit(2);
}
