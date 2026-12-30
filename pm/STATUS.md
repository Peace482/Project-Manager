# Project Manager: Status
Goal: a personal app where I keep a list of projects, talk to each one by typing, pasting or (soon) voice, and Claude Code does the work in the project's folder, so I never copy and paste between chats and tools. Each project has a spec and a checklist the app keeps up to date. Dates are day only.

## What you can do now
- Add projects, and send each one messages by typing, talking or adding files.
- Claude does the work in the project's folder, in Build or Plan mode, for as long as you choose.
- See a checklist and percent done for each project.
- Ask about your GitLab projects from any send.
- New work in a project with a GitHub copy is saved and uploaded right away (Build sends).
- Pick between pictures, sounds or 3D screenshots right inside Claude's answer, or write your own.
- Talk, paste or add files in every message box.
- Send more while Claude is working: it is added to that work, or starts a new agent if you pick that.
- Start the app with no terminal windows, and have it start when you sign in if you choose.
- Open Game development for Sound options and Generate image, or ask for either in the inbox (Lovable spends credits).
- Ask Claude on the phone what is going on: PersonalOS keeps a current record.

## Now, in this order
### A. Make the project public
- [x] Rehearse removing my email from the history on a throwaway copy (2026-12-24)
- [x] New saves use GitHub's no-reply address (2026-12-24)
- [x] Make a new repository for the clean copy (2026-12-24)
- [x] Push a clean copy with no old history to the new public repository (2026-12-24)

### B. Connect GitLab
- [x] Sends can read my GitLab projects (2026-12-24)
- [x] Try it on a real question (2026-12-30; sends read and update PersonalOS)

### Per-project rules (added 2026-12-24)
- [x] A Rules box on each project page, with a "Shared repo" preset, showing the saved rules (2026-12-24)
- [x] Rules written in plain English are turned into a list, shown back, and stored outside the project (2026-12-24)
- [x] Hard rules are enforced during each send; the answer shows what was blocked (2026-12-24)
- [x] A clean-repository rule keeps pm/ and CLAUDE.md out of the project's Git status (2026-12-24)
- [x] Tested with real sends: a push to main is refused despite full access, a project without rules is unchanged (2026-12-24)

### Tidy pm/ and sharing (added 2026-12-24)
- [x] New projects keep only SPEC, STATUS, AGENTS and DECISIONS in pm/, with each job in pm/runs/ (2026-12-24)
- [x] Tidy button: moves job files into pm/archive/ and deletes nothing (2026-12-24)
- [x] Handoff button: writes pm/HANDOFF.md and opens the folder (2026-12-24)
- [x] Both buttons tested on a throwaway folder (2026-12-24)

### Choices made on 2026-12-24 (without asking)
- The two commits on the public repository were already clean, so nothing was replaced or force-pushed.
- Removed the release scripts too, since they could not run without the files asked to be removed.
- A message "says push" only if the word is not negated, as in "do not push", and not just part of a repeated question.
- A rules box change applies from the next send.
- Tidy waits while a send is running.
- HANDOFF.md is left out of Git, and lists recent send titles when there are no job reports.

### Choices, sounds and pictures (added 2026-12-25)
- [x] A. Choices with a picture, a sound or a 3D screenshot each; picking one moves the others aside (2026-12-25)
- [x] B. A Sound options button that looks for sounds with Roblox Studio (2026-12-25; the message itself not yet tried in a real send)
- [x] C. Add a sound file and get its words in the message box (2026-12-25; tested with a real m4a)
- [x] D. Reference photos, and a Generate image button that uses Lovable (2026-12-25; tested with a fake Lovable only)
- [x] Press Generate for the first time with the real Lovable, and check the pictures arrive (2026-12-30; pictures were made from the inbox)
- [x] E. Write it all up (2026-12-25)

- [x] Send while work runs: add to it by default, or start a new agent, on every input (2026-12-26)
- [x] An added sound file shows its full length at once (2026-12-26)
- [x] The app starts and stops cleanly after a reboot, with no terminal windows; restart and start-at-sign-in scripts (2026-12-26; tried on a second copy)
- [x] Switch my running app over to the new start script (2026-12-30)
- [x] Clicking my taskbar icon starts the app, even right after turning the computer on (2026-12-30; not yet tried after a real restart)
- [x] The status panel lists what is not done at the top (2026-12-30)

### Changes asked for on 2026-12-25
- [x] Tidy never touches the checklist (2026-12-25)
- [x] Sound options and Generate image in a Game development drop-down beside Tidy and Handoff (2026-12-25)
- [x] Sound options searches with my words as typed (2026-12-25)
- [x] Generate image: a box for what I have, a box for what I want, and notes; no reference photo setting (2026-12-25)
- [x] Make pictures and sound options from the inbox too (2026-12-25; fake Lovable only)
- [x] Remove Sound file to words (2026-12-25)
- [x] A current record of all projects in PersonalOS (2026-12-25)

### Changes asked for on 2026-12-26
- [x] Nothing undated stays at the top of Saved entries (2026-12-26)
- [x] Picture and sound choices sit inside the answer, not above the inbox (2026-12-26)
- [x] A blank "Something else" on those choices (2026-12-26)
- [x] Microphone, paste and files in every message box (2026-12-26)

### Choices made on 2026-12-26 (without asking)
- The Rules box got the microphone only, since a file is not a rule.
- A choice set shows under the first answer written after it.
- "Something else" on pictures ticks the Lovable box when the words ask for a change; it can be unticked before Enter.
- The stray note left in the inbox folder was not deleted, only no longer listed.

### Choices made on 2026-12-25 (without asking)
- A 3D model is shown as a screenshot picture; there is no 3D viewer.
- pm/options/ is left out of Git, like pm/refs/, so picture and sound files do not pile up in the history.
- A set that has been answered gets a PICKED.txt and is no longer shown. Moved files go to pm/options/_discarded/.
- Lovable is blocked for every ordinary send, because it spends credits.
- Roblox sounds can be copied to the PC with Roblox's own download call (tried once through Studio, then deleted). The copy is only for listening before the pick.
- The sound button was not used to insert anything into the game during the build.
- Lovable is already connected through the Claude account, so no second copy was added at user scope and no new sign-in is needed.
- One Lovable art project is shared by all projects. Its id is kept in the home folder.
- Generate waits until no other send is running, so paid-for pictures cannot be lost in a clash.
- Studio is looked at for things to match only when the "already made" box is left blank.
- A Generate send still cannot publish, share, delete or approve anything in Lovable.
- Testing the fake Lovable showed a request could be charged twice for a new project; the request now says to create the project and ask in one step.
- An empty DECISIONS.md is now made only for a brand new project, not beside a spec that already holds the decisions.

### More credits, so work never stops (plan: [PLAN-more-credits.md](PLAN-more-credits.md))
- [x] Write the plan (2026-12-24)
- [ ] Say when Claude's limit is reached, and when it resets
- [ ] Add a second worker (Codex), then switch over by itself
- [ ] Add Copilot Student
- [ ] Lovable, for web projects only

### C. Then
- [x] After saving new work, also upload it to that project's GitHub (switched on 2026-12-24)
- [x] Check that the first automatic upload works (2026-12-25)
- [ ] Fix: a second send that changes the app's own code can end as failed, because the app restarts while finishing it
- [x] Add any kind of file; pictures and sound show in the message (2026-12-24)
- [x] Every project gets a checklist, filled from what I say (2026-12-24)
- [x] Sound files: write down the words so Claude can use them (2026-12-25; removed the same day, not wanted)
- [ ] Clear out added files that are never used
- [x] Image and sound generation, offered as choices in answers (2026-12-30; Generate image and Sound options)

## Done
- [x] Built from open-source Vibe Kanban, own private repo, credit in README (2026-12-21)
- [x] My Projects page: add a project with a folder, Browse, projects persist (2026-12-21)
- [x] Per-project inbox saved as files in pm/inbox, kept out of Git (2026-12-21)
- [x] Rebrand to Project Manager with my own stone P icon (2026-12-21)
- [x] One-click start and stop scripts and a desktop shortcut (2026-12-22)
- [x] Send: Claude Code works in the project's folder, remembers the conversation, Stop button, 20-minute limit (2026-12-22)
- [x] Teal accent colour; cost line, New conversation button and divider (2026-12-22)
- [x] Simple and technical views of new answers (2026-12-22)
- [x] Both answer versions requested in every Send, new or resumed; no AGENTS workaround was needed (2026-12-22)
- [x] Public-safety scan of the repo (2026-12-22)

## Next, in this order
### Top priority
- [x] Remove the rule "never change crates/ via Send" from pm/AGENTS.md (2026-12-23)
- [x] Sends start with no console windows; Stop and surviving a crates/ save still work (2026-12-23)
- [x] Mic server part: POST /api/pm/transcribe runs whisper on this PC, 25 MB limit, deletes the recording; tested with a real WAV (2026-12-23)
- [x] Mic button with local Whisper: talk, and the words land in the message box (2026-12-23)
- [x] Recording looks like ChatGPT's: the mic button turns into a square stop button, and pressing it turns the recording into words (2026-12-23)
- [x] Recording shows a row of small dots that become upright lines as tall as the sound is loud (2026-12-23)
- [x] An X on the other side of the dots throws away the current recording; text already in the box stays (2026-12-23)
- [x] Teal outline around the chosen Build or Plan button, so the choice is clear (2026-12-23)

### Second priority: project list
- [x] Small trash can instead of the big Remove button (2026-12-23)
- [x] Removing needs the project name typed exactly before it can be confirmed (2026-12-23)
- [x] Percent done bar on each project (2026-12-23)
- [x] Running, failed or stopped mark and last message day on each project (2026-12-23)

### Added 2026-12-23, to do later
- [x] Long recordings must not repeat one sentence over and over (2026-12-23: a 5 minute recording came through clean)
- [x] Stop recording button in the app's teal shades, not orange or red; use only those shades wherever a colour is needed (2026-12-23)
- [x] Indent the bullet dots and the files-changed list so they do not touch the edge of their box (2026-12-23)
- [x] When Claude asks me to decide: show the good options as multiple choice, plus a blank one I can type or talk into, and an Enter button that sends it as a new saved entry showing my choice (2026-12-23)
- [x] Yes or no decisions get a check mark and an X: the check sends at once; the X opens a box (type or talk) for why, or what should be different, then sends (2026-12-23)
- [x] Things I must do myself (for example in VS Code) look clearly different (2026-12-23)
- [x] Error messages in a colour that stands out but matches teal (purple), never red (2026-12-23)
- [x] A "What does this mean?" button on choices and tasks that explains without doing anything (2026-12-23)
- [x] The explanation is a small ? at the side, and every possible choice is listed (2026-12-23)
- [x] A finished overlapping send shows it is waiting, and the conversation hears what it changed (2026-12-23)

### The conversation (added 2026-12-23)
- [x] A conversation can go on forever: it compacts itself again and again, and the meter never goes past full (I once saw 120%). New conversation stays for brand new features (2026-12-23)

### The send area (added 2026-12-23, to do later)
- [x] Choose how long a send may run (10 min, 30 min, 1, 3 or 8 hours, or type a time); long sends save as they go (2026-12-23)
- [x] Sends can work at the same time, even on the same files: an overlapping send works in its own Git worktree and Claude combines any clash (tested with real sends, 2026-12-23)
- [x] Shorter date on each send: no year, no seconds (2026-12-23)
- [x] A few words saying what is being done, instead of the start of the prompt (2026-12-23)
- [x] Symbols instead of words for the status, so a long error never pushes the summary out of sight (2026-12-23)
- [x] Click a send to jump to its saved entry (2026-12-23)
- [x] Show running sends, all that ended in the last hour, and always the newest 3 (2026-12-23)
- [x] While the app restarts itself, say what is happening instead of "Internal server error" (2026-12-23)

### Made solid (added 2026-12-23)
- [x] Headings, lists and bold in answers show as such, not as symbols (2026-12-23)
- [x] The strict code check (clippy) passes on this Windows PC (2026-12-23)
- [x] Every test in the main project passes on this Windows PC (2026-12-24)
- [x] The project pages were clicked through in a real browser, and what turned up was fixed (2026-12-23)

### 1. Make the repo public safely
- [x] Apply scan fixes: .gitignore, SECURITY.md, PostHog in docs, README says modified, remove upstream deploy workflows, delete old plan file, trim UPSTREAM-README.md (2026-12-23)
- [x] Remove the two leftover release workflows (pre-release.yml, publish.yml) (2026-12-23)

### 2. The project brain
- [x] Every project gets pm/SPEC.md, pm/STATUS.md, pm/AGENTS.md and CLAUDE.md, created automatically when a project is added (2026-12-22)
- [x] What I say in the inbox updates SPEC and STATUS; a complete reversal makes it ask once (2026-12-23)
- [x] Plan mode button: only the pm/ files can change; Build mode does the work (2026-12-22)
- [x] It works on the item I ask for, not everything at once (2026-12-23)
- [x] Checklist panel on the side of each project showing STATUS.md (milestones, subparts, progress), updating itself (2026-12-22)
- [x] One Send button (no save-then-send, no send again); Stop stays (2026-12-23)

### 3. Faster work
- [x] Several Sends at once in a project: up to 4, each with its own job line and Stop, sharing the project folder for now (no git worktrees yet) (2026-12-22)
- [x] Conversation size meter with a hint at about 60%; compact earlier (2026-12-22)
- [x] A Send survives the backend restarting when the app edits itself (2026-12-22)
- [x] Notification sound when a Send finishes (built-in choices, or upload a sound or a video's audio) (2026-12-23)
- [x] Remove button on project cards (list only; "Folder missing" note) (2026-12-22)

### 4. Connections
- [ ] Lovable projects as another worker
- [x] Roblox Studio connection (2026-12-30; sends on the game project use Studio)
- [x] Photo and PDF upload (2026-12-23)
- [ ] Phone access
- [ ] Copilot Student as an agent

### 5. Cleanup
- [x] Start script waits for the backend before opening the page (2026-12-23)
- [x] An About credit line, old artwork removed, and a transparent-background P (2026-12-23)
- [x] Test runner (pnpm test) and the remote-web type errors fixed (2026-12-23)
- [x] Delete the unused extra copy at C:\Dev\project-manager (already gone, 2026-12-23)
