# Project Manager: Spec

## Goal
A personal app where the owner keeps a list of projects and talks to each one by typing, pasting or (soon) voice. Claude Code does the work in the project's folder, so there is no copying and pasting between chats and tools. Each project has its own spec and checklist, which the app keeps up to date. Dates are day only.

Progress is tracked in [STATUS.md](STATUS.md).

## What exists now
- Built from open-source Vibe Kanban (Apache-2.0), with a credit line in the app.
- **My Projects** page: add a project with a name and a folder (with Browse), see percent done, remove one by typing its name.
- **Inbox** per project: messages and answers are saved in `pm/inbox/`, which Git ignores. Type, talk (local Whisper), or add files.
- **Send** runs Claude Code in the project's folder, in Build or Plan mode, and keeps one conversation going; it compacts itself, with a meter.
  - A chosen time limit: 10 minutes, 30 minutes (the default), 1, 3 or 8 hours, or a typed time up to 72 hours. Long work is saved with Git commits.
  - Up to 4 sends at once. An overlapping one works in its own copy, and the changes are combined.
  - A send list with status symbols and short labels, and a sound when one finishes.
- Each answer has a simple and a technical view, choices to click with explanations, the files changed and a cost line.
- Sends can read the owner's GitLab projects. Standing rules in the home folder are added to each Build send.
- Every message carries the rules that keep the project's spec and checklist up to date.
- A plain-words message while the app rebuilds itself. Start and stop scripts, a desktop shortcut and the stone P icon.

## Full scope

### Make the repo public safely
Apply the safety scan fixes and publish a clean copy with no old history, using GitHub's no-reply address.

### Keep GitHub current
When new work is finished in a project with a GitHub copy, Claude commits it and uploads it right away, without asking. Switched on through the owner's standing rules. It does not upload commits that carry a personal email, or anything that looks secret or private.

### Per-project rules
Each project can have rules that limit what Claude does there.

**The "Shared repo" preset:**
1. Never push to main or master.
2. Never commit while on main or master.
3. Never force-push.
4. Never change anything under .github.
5. Never push at all unless the message says "push".
6. Keep the app's own files (pm/, CLAUDE.md) out of the repository.
7. Work on a branch named claude/<short-topic>.

**Writing rules:** typed in plain English, turned by Claude into a list (no pushing or committing to a branch, no force push, protected files, blocked commands, clean repository, or a "soft" note), and shown back.

**Where they are stored:** `.project-manager/project-rules/` in the home folder. The scripts for each send are in `.project-manager/runs/`. Nothing is written into the project's repository, apart from lines in its private `.git/info/exclude`.

**How they are enforced:**
- A Claude Code PreToolUse hook, passed to the run with `--settings`, checks every command and file change and refuses with the reason. It holds although sends skip permission prompts.
- Git hooks, switched on only for the run through environment settings, refuse the commit or push even inside a script. The project's own Git hooks still run.
- The answer lists what was blocked. If the rules cannot be read or checked, the send does not start.

**What is not enforced:**
- "Soft" rules: they are only added to the message.
- Changes made without Git: connected services such as GitLab or GitHub tools, the `gh` program, or web requests.
- A script can still edit a protected file; committing that file is refused.
- A determined program could switch Git's checks off. They stop mistakes, not an attacker.
- "Unless I say push" looks for the word in the message.
- A file already committed cannot be hidden by the clean-repository rule.

### Tidy and share
- pm/ keeps only SPEC.md, STATUS.md, AGENTS.md and DECISIONS.md at the top; each job's files go in pm/runs/<date-name>/.
- **Tidy** moves older job files (LONG-RUN*, REPORT*, BUILD*, PLAN*, *-PROGRESS) into pm/archive/. It deletes nothing, and never moves the checklist, a status or to-do file, or a file that SPEC.md or STATUS.md points to.
- **Handoff** writes pm/HANDOFF.md (goal, checklist, latest decisions, recent work) to paste into another chat, and opens the folder. Nothing from pm/inbox goes in.

### Choices, sounds and pictures (added 2026-12-25)

**Choices to look at or listen to.** A set is a folder `pm/options/<date-name>/` holding the files (png, jpg, webp, gif, svg, wav, mp3, ogg, m4a) and `OPTIONS.md`, which lists them in order. Each set shows inside the answer that made it, as the same multiple choice as other questions: A, B, C with a picture or a play button and one line, then "Something else" to write your own. A 3D model is shown as a screenshot picture.
- Picking sends "Build option N from pm/options/<folder>. Only that one, then stop." Only after it is sent are the other files moved to `pm/options/_discarded/<folder>/`. Nothing is deleted.
- The app serves only those file types, and only from that project's own `pm/options/`.
- New projects get the rule: for anything visual, audio or about game feel, make 3 to 5 options, stop and wait; commit after every approved change; free tools only; never download audio or video from YouTube or anywhere without the rights. Every send is also told the OPTIONS.md format.

**Where the tools are.** A "Game development" drop-down beside Tidy and Handoff holds Sound options and Generate image; either or both can be open. Everything they do can also be asked for in the inbox.

**Sound options.** A form asks what the sound is for and searches with those words as typed (a leading "sound for" is dropped), then: 5 free sound effects from the Roblox Creator Store in `SoundService/SoundOptions`, files copied into a choices folder if Roblox allows, and a wait for the pick. In the inbox, asking for sound options does the same.
- Files can be copied to the PC with Roblox's own download call through the Studio connection (tried once, 2026-12-25). The copy is only for listening before the pick.
- It needs Studio open, and a send working in the project's folder.

**Generate image.** The form has a box for pictures of what is already made, a box for pictures of what is wanted, and a text box. Any of them can be left blank, though not all three. The words win over the pictures. With nothing in "already made", Studio is looked at for things to match.
- In the inbox: paste pictures and say what each is for. A box "Let this message make pictures with Lovable (spends credits)" appears when the message mentions pictures, and starts ticked when a sentence asks for one. It can be changed before Send. Without the tick, Lovable is blocked.

- **Spending:** Lovable is blocked unless Generate was pressed or the inbox box was ticked. Such a send cannot publish, share, delete or approve anything in Lovable.
- **Free:** everything else here. It uses the Claude subscription like any send. Lovable uses the owner's Lovable credits.
- **Where the app keeps its own notes:** `.project-manager/` in the home folder (the art project's id).
- **Testing:** a file `.project-manager/lovable-fake.json` (MCP server settings) makes Generate use a stand-in instead, and the page says so.

**Not verified:** Generate with the real Lovable (never called during the build), including whether its pictures download and what they cost. The inbox route was tested with the stand-in. The Sound options message has not been run as a real send. The screenshot step has not been tried.

**Not enforced:** the block covers the Claude that runs a send. A send could still reach Lovable by starting another Claude from a command, or press Generate by calling the app's own address. Nothing does either by itself.

### Adding to running work (added 2026-12-26)
While a send runs, every input shows "Add to the running work" (the default) or "New agent".
- **Add:** a Claude Code hook hands the message to the running send after its current step, or just before it would finish. The answer appears under the first message, and the added one says whether it was read.
- It waits and runs afterwards instead when it needs something the running send does not have: Lovable, or the other of Build and Plan. So does anything not read in time. Stopping the work means unread messages are not sent.
- The added message gets its own time limit on top of what has passed.
- **New agent:** works beside it in its own copy, as before. Copies have no Roblox Studio connection.

### The project brain
- Adding a project creates `pm/SPEC.md`, `pm/STATUS.md`, `pm/AGENTS.md` and `CLAUDE.md`.
- What the owner says in the inbox updates the spec and checklist. A complete reversal makes it ask once.
- **Plan mode** can change only the `pm/` files. **Build mode** does the work.
- It works on the item asked for, not everything at once.
- A side panel shows `STATUS.md` (milestones, subparts, progress) and updates itself.
- One Send button, with Stop.

### Faster work
- Several Sends at once in a project. One that overlaps another works in its own Git worktree; its changes are merged back without commits, and Claude combines any clash.
- A conversation can go on forever: it compacts itself at about 60%, and a meter shows how full it is, never past 100%. New conversation is for brand new features.
- A Send survives the backend restarting when the app edits itself.
- A sound when a Send finishes: built-in choices, or an uploaded sound or video's audio.
- A mic button using local Whisper.
- A Remove button on project cards. It removes from the list only, and a missing folder is noted.

### Connections
- Connected services, such as GitLab.
- Lovable projects as another worker.
- Roblox Studio.
- Photo and PDF upload.
- Phone access.
- Copilot Student as an agent.

### Starting and stopping (changed 2026-12-26)
- `start-app.ps1` starts both parts with no windows (`conhost --headless`), writing to `logs/backend.log` and `logs/frontend.log` (the last run is kept as `.previous.log`). It waits until the server answers `/api/health` and the page loads, then opens `/pm` once in the default browser. Already running: it only opens. A second start while one is waiting does nothing. After 20 minutes it gives up and names the log files.
- A process counts as the app's only when its command line or program path belongs to this folder. `.app-pids.txt` is a note; nothing trusts it, so an old one after a reboot is harmless.
- `stop-app.ps1` stops both, including ones the old start script opened. `restart-server.ps1` restarts only the backend. Sends that are running carry on.
- `install-autostart.ps1` / `remove-autostart.ps1` add or remove a Startup folder shortcut. Off by default. At sign-in the browser is not opened.
- `scripts/fix-taskbar-icon.ps1` turns a pinned Brave app icon into one that starts the app, then opens its app window.
- All take `-BackendPort` and `-FrontendPort`, which is how a second copy can be tried.

### Cleanup
- The start script waits for the backend before opening the page.
- "Project Manager Cloud" wording, an About credit spot, leftover old icons, a transparent-background P.
- A test runner (Vitest) and the remote-web type error (`starCount`).
- Delete the unused extra copy of the project.

## Decisions
- **2026-12-21:** Started from open-source Vibe Kanban (Apache-2.0); own private repo with a credit line; will go public but not as a fork. All AI work stays in the owner's own folders.
- **2026-12-21:** Mic = record in the browser and transcribe locally with Whisper. No browser dictation.
- **2026-12-21:** Code projects live in this app; image and connector-heavy work stays in Claude chats.
- **2026-12-22:** No read-only modes and no "are you sure" prompts, except one ask when something completely reverses an earlier decision. Speed first. Undo comes from Git.
- **2026-12-22:** Dates are day only, no times. The owner wants to stop chatting elsewhere and talk only to this app; each project keeps its own spec and checklist.
- **2026-12-22:** Build Plan mode: it only edits the `pm/` files. Build mode stays the default and has no read-only mode.
- **2026-12-22:** Remove the two leftover release workflows that deploy to the original project's servers.
- **2026-12-22:** Keep `pm/SPEC.md` and `pm/STATUS.md` public in this repo.
- **2026-12-22:** The mic button is the top priority; talking is how the owner writes almost every message.
- **2026-12-22:** Removing a project is an exception to "no are-you-sure prompts": the owner must type the project name exactly before it can be confirmed.
- **2026-12-22:** The project list gets a small trash can in place of the big Remove button, plus percent done and a running mark. Second priority, after the mic.
- **2026-12-23:** The recording screen should look like ChatGPT's, and the chosen Build or Plan button gets a clear teal outline. A square stop button ends the recording and turns it into words; an X throws away only the current recording.
- **2026-12-23:** Where a colour is needed, use the two teal shades (as on the selected My Projects button and the status bar). No orange or other clashing colours.
- **2026-12-23:** Decisions Claude asks for should be answerable by clicking a choice, or typing or talking into a blank one, without using the inbox box.
- **2026-12-23:** Sends should be able to work at once even on the same files, with a manager that combines their changes.
- **2026-12-23:** The send area is only for running and recent sends; saved entries hold the history.
- **2026-12-23:** Next steps and choices are clickable: check or X for yes or no, lettered choices with explanations plus a blank one, and a distinct look for things the owner must do himself. Each answer is a new saved entry that repeats the question.
- **2026-12-23:** Errors use a purple that matches the teal. No red.
- **2026-12-23:** The send manager follows Claude Code's way: each send works in its own Git worktree. Finished sends leave the send list after 6 hours.
- **2026-12-23:** One conversation should be able to go on forever by compacting itself; New conversation is for brand new features.

- **2026-12-23:** The fixed 20-minute limit is replaced by a chosen one, so work can run overnight. No endless option. Long work saves itself as it goes, without being asked.

- **2026-12-23:** The send list shows running sends, everything that ended in the last hour and always the newest 3, with no upper limit (replaces 6 hours). Each line is a status symbol, a few words for the task (written by a small Claude model) and the date; pressing it jumps to the saved entry.
- **2026-12-23:** When the server is down, the pages must say why in plain words, not "Internal server error".

- **2026-12-23:** Choices and tasks can be explained on request, without acting. Claude writes the explanation along with the choice, so opening it is instant and sends nothing.

- **2026-12-23:** Explanations open from a small ? beside each choice, so the list stays clean. Every choice that is really possible is listed.
- **2026-12-23:** The spec and checklist rules are sent with every message, so every project follows them, whatever instruction files its folder already has.
- **2026-12-23:** Photos and PDFs are saved in the project's ignored inbox and named in the message. The finish sound is off until one is picked.

- **2026-12-24:** Priorities: first make the project public, second connect GitLab, then the rest.
- **2026-12-24:** Sends can use the owner's GitLab connector. Most tools that change GitLab are blocked.
- **2026-12-24:** Any file except programs and scripts can be added. Pictures, sound and video show in the message.
- **2026-12-24:** The project is public as a single clean commit, without the earlier history.
- **2026-12-24:** Later: image and sound generation offered as choices in answers.

- **2026-12-24:** The owner's standing rules live in a private file in the home folder, outside every project, and are added to each Build send.
- **2026-12-24:** Every commit of new work is also uploaded to that project's GitHub. This replaces saving without pushing.
- **2026-12-24:** Automatic uploading is switched on for every project with a GitHub copy. The owner accepts that for Project Manager it is public at once.
- **2026-12-24:** The owner must never be left without an AI to work with. Claude is used first, then the next best worker, then the third, keeping quality close to Claude's. Plan: [PLAN-more-credits.md](PLAN-more-credits.md).

- **2026-12-25:** Choices can hold pictures, sounds and 3D screenshots, read from `pm/options/`.
- **2026-12-25:** Free tools only. The one paid exception is Lovable, and only when the owner presses a Generate button; never automatically.
- **2026-12-25:** Images are made through Lovable from inside this app (replaces "image work stays in Claude chats" from 2026-12-21).

- **2026-12-25:** Game tools sit in a "Game development" drop-down, and the inbox can do everything they do, including making pictures (replaces "only from a Generate button").
- **2026-12-25:** Sound file to words and the "Use reference photos" setting are removed; reference pictures go with each request.
- **2026-12-25:** Tidy never touches the checklist.
- **2026-12-25:** PersonalOS keeps a current record of all projects, so a phone chat knows what is going on.

- **2026-12-26:** Picture and sound choices show inside the answer, never in a box above the inbox, and always have a blank option to write your own.
- **2026-12-26:** Every box for writing a message can also take talking, pasted pictures and files.
- **2026-12-26:** Nothing may stay stuck at the top of Saved entries; only dated messages are listed.

- **2026-12-26:** A message sent while work is running is added to that work by default, read between two steps, as Claude.ai does. "New agent" stays as a choice (up to 4). This goes for every input, and every new one.
- **2026-12-26:** Sounds must show their true length at once.

- **2026-12-26:** The app starts with no terminal windows. Starting at sign-in is possible but off unless the owner turns it on.

- **2026-12-30:** The taskbar icon must start the app by itself; no PowerShell window should ever be needed.

- **2026-12-30:** The status panel shows: What you can do now (short), Next steps, Later, and Done. Lines are plain words; dates stay in the file but are not shown. Big future plans go under Later and are not counted in the percent.
- **2026-12-30:** Anything half written stays when a page is left and opened again.

- **2026-12-30:** Every part of the status panel is a drop-down (replaces the always-open parts). "What you can do now" explains the project and lists its features as buttons; nothing to act on goes there. Actionable things are only in Next steps. Every project keeps this up by itself.

- **2026-12-30:** Wanted, not built yet: besides adding a message to the running work (read after the current step), a way to make the work consider it right away ("Tell it now").

- **2026-12-30:** Built "Tell it now" (owner's pick): it stops the current step and continues the same conversation with the new message. Adding to the running work stays the default.

## Not yet decided
- Which worker comes second. It depends on the paid plans the owner has.
