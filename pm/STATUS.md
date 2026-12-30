# Project Manager: Status
Goal: a personal app where I keep a list of projects, talk to each one, and Claude Code does the work in the project's folder, so I never copy and paste between chats and tools.

## What you can do now
- Keep a list of projects and send each one messages by typing, talking, pasting or adding files.
- Claude does the work in the project's folder, and you can add more while it works.
- Answer Claude by clicking choices, including pictures and sounds, or write your own.
- See each project's progress, what is next and what is planned for later.
- Ask for game sounds or pictures, set rules for a project, and make a summary to share.
- Open the app from the taskbar, even right after turning the computer on.

## Next, in this order
- [ ] Tell you when Claude's limit is reached, and when it comes back
- [ ] Add a second worker (Codex) that takes over by itself when Claude runs out
- [ ] Add GitHub Copilot as another worker
- [ ] Fix: two pieces of work changing the app at once can end as failed
- [ ] Clear out added files that are never used

## Later
- Use the app from your phone
- Use Lovable as a worker for website projects

## Done
- [x] Clicking the taskbar icon starts the app and opens it (2026-12-30)
- [x] The status panel shows what you can do, what is next, later plans and what is done (2026-12-30)
- [x] Words you have typed stay when you leave a page and come back (2026-12-30)
- [x] Status lists are written in plain words (2026-12-30)
- [x] Lovable made real pictures from a message in the inbox (2026-12-30)
- [x] Claude can read and update your GitLab notes (2026-12-30)
- [x] Send more while Claude is working: it joins that work, or starts a second worker if you choose (2026-12-26)
- [x] A sound file you add shows its full length right away (2026-12-26)
- [x] The app starts with no black windows and recovers after the computer restarts (2026-12-26)
- [x] You can restart just the server, or have the app start when you sign in (2026-12-26)
- [x] Picture and sound choices appear inside Claude's answer, not above the inbox (2026-12-26)
- [x] Every choice has a 'Something else' space for your own words (2026-12-26)
- [x] Every writing box takes talking, pasted pictures and files (2026-12-26)
- [x] Nothing without a date can get stuck at the top of your messages (2026-12-26)
- [x] Choose between pictures, sounds or 3D previews; the others are moved aside, not deleted (2026-12-25)
- [x] Sound options: ask for five game sounds from Roblox Studio and pick one (2026-12-25)
- [x] Generate image: describe a picture, add examples, and let Lovable draw choices (2026-12-25)
- [x] Lovable can never spend credits unless you press for it (2026-12-25)
- [x] Sound and picture tools sit together under Game development (2026-12-25)
- [x] Sound searches use your words exactly as you type them (2026-12-25)
- [x] Tidy never moves your checklist (2026-12-25)
- [x] A short record of all projects is kept so your phone chat knows what is going on (2026-12-25)
- [x] New work is uploaded to GitHub by itself (2026-12-25)
- [x] The app's code is public on GitHub, without your email address in its history (2026-12-24)
- [x] Set rules for each project in plain words, such as never push to the main copy; they are enforced (2026-12-24)
- [x] A Tidy button puts old work notes away without deleting anything (2026-12-24)
- [x] A Handoff button makes a summary you can paste into another chat (2026-12-24)
- [x] Sends can read your GitLab projects (2026-12-24)
- [x] Add any kind of file to a message; pictures and sounds show (2026-12-24)
- [x] Every project gets a checklist made from what you say (2026-12-24)
- [x] Wrote a plan for carrying on when Claude's limit runs out (2026-12-24)
- [x] The app's own checks all pass on this computer (2026-12-24)
- [x] Talk instead of typing: your speech is turned into text on this computer (2026-12-23)
- [x] While recording, dots show how loud you are, with buttons to stop or throw it away (2026-12-23)
- [x] Long recordings no longer repeat one sentence over and over (2026-12-23)
- [x] Build or Plan: the one you picked has a clear outline (2026-12-23)
- [x] Remove a project with a small trash can, after typing its name (2026-12-23)
- [x] Each project shows percent done, its last message day and whether it is working (2026-12-23)
- [x] Claude's questions become buttons to click, with a ? that explains each one (2026-12-23)
- [x] Things only you can do look clearly different (2026-12-23)
- [x] Error messages use a purple that matches the app (2026-12-23)
- [x] Conversations can go on forever, with a bar showing how full they are (2026-12-23)
- [x] Choose how long Claude may work, from 10 minutes to overnight (2026-12-23)
- [x] Several pieces of work can run at once and are combined afterwards (2026-12-23)
- [x] A list shows what is running and what just finished; click one to jump to it (2026-12-23)
- [x] A plain message appears while the app is restarting (2026-12-23)
- [x] Answers show headings and lists properly (2026-12-23)
- [x] A sound can play when work finishes (2026-12-23)
- [x] Add photos and PDF files (2026-12-23)
- [x] What you say updates the project's plan and checklist (2026-12-23)
- [x] Old leftovers from the original app were removed and the credit added (2026-12-23)
- [x] Send a message and Claude does the work in that project's folder; you can stop it (2026-12-22)
- [x] Each answer has a simple version and a technical version (2026-12-22)
- [x] Start and stop the app from a desktop shortcut (2026-12-22)
- [x] Each project has its own plan and checklist shown beside it (2026-12-22)
- [x] Plan mode changes only the plan, never the code (2026-12-22)
- [x] Work carries on even if the app restarts (2026-12-22)
- [x] A page of your projects, each linked to a folder (2026-12-21)
- [x] A message inbox for each project, kept private on this computer (2026-12-21)
- [x] The app got its own name, icon and teal colour (2026-12-21)

## Choices made (without asking)
- The two commits on the public repository were already clean, so nothing was replaced or force-pushed.
- Removed the release scripts too, since they could not run without the files asked to be removed.
- A message "says push" only if the word is not negated, as in "do not push", and not just part of a repeated question.
- A rules box change applies from the next send.
- Tidy waits while a send is running.
- HANDOFF.md is left out of Git, and lists recent send titles when there are no job reports.
- The Rules box got the microphone only, since a file is not a rule.
- A choice set shows under the first answer written after it.
- "Something else" on pictures ticks the Lovable box when the words ask for a change; it can be unticked before Enter.
- The stray note left in the inbox folder was not deleted, only no longer listed.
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
