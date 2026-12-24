# Plan: more credits, so work does not stop

Written 2026-12-24. Nothing here is built yet. Points marked (check) were not verified, because the send that wrote this could not search or run anything.

## What the owner wants
- Never be left with no AI to work with, and still get a lot of work done.
- Use Claude first, until it is used up, then the next best, then the third.
- Keep quality close to what Claude gives now.

## The order
| Order | Worker | Good for | Limit |
|---|---|---|---|
| 1 | Claude Code | Everything | Its usage limit |
| 2 | Codex, on a ChatGPT paid plan (check the owner has one) | Code in any project folder | Its own limit |
| 3 | GitHub Copilot CLI, on Copilot Student | Code in any project folder | A monthly allowance; the strongest models may not be offered to students (check) |
| Separate | Lovable | Web apps made in Lovable only | Lovable credits |

Lovable cannot be a general backup: it builds in its own online workspace, so it cannot work on the Roblox game or on this app's folder (check whether a Git-synced project changes this for web apps).

## How it works
1. Each worker is a program run in the project's folder, as Claude is now. The app already contains code for Codex and Copilot (`crates/executors`), from the project it was built from.
2. When Claude answers that its limit is reached, the app sends the same message to the next worker, and says which one did the work.
3. The new worker gets the spec, the checklist and the last few messages, because it does not share Claude's memory.
4. Claude is tried again after its limit resets.
5. Work is saved with commits, so a half-done job can be picked up.
6. A worker that would charge extra money is never used.

## Using less
- Run one long send at a time, not three.
- Start a new conversation for each new feature. A long one costs much more on every send.

## Build steps
1. Notice Claude's limit and say so in the app, with the reset time.
2. Add Codex as a worker, with a choice by the Send button.
3. Switch over by itself when a limit is reached.
4. Add Copilot.
5. Show which workers are available.
6. Lovable, for web projects only.

## What the owner has to do
1. Say whether there is a paid ChatGPT plan.
2. Get GitHub Copilot Student approved on the GitHub account.
3. Install and sign in to each program once (Codex, Copilot).
4. Turn off any "extra usage" or overage billing.
