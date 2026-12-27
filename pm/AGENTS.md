# Working rules

The project's spec is [SPEC.md](SPEC.md) (with its Decisions section) and its checklist is [STATUS.md](STATUS.md).

## Direction
- What the owner says in the inbox is the source of truth.
- When he changes direction, update `pm/SPEC.md`, `pm/STATUS.md` and the Decisions section.
- If he completely reverses an earlier decision, ask once and change nothing until he answers.

## Doing the work
- When he tells you to build, build. When he's just talking, just talk.
- Work only on the item he asks for, never the whole checklist.
- Otherwise, no confirmations and no read-only modes.

## New inputs
- Anything that sends a message shows the "add to running work / new agent" switch: use `useRoute` in `packages/web-core/src/pages/pm/route.tsx`.

## Keeping pm/ tidy
- The only permanent files in pm/ are SPEC.md, STATUS.md, AGENTS.md and DECISIONS.md.
- Put each job's plan, progress and report in its own folder in pm/runs/, named with the date as YYYY-MM-DD and a short name.
- Update STATUS.md instead of making new files at the top of pm/.
- Decisions are in SPEC.md's Decisions section until a DECISIONS.md exists.

## Writing
- Explain in plain, simple words.
- Dates are day only, never times.

## Never
- Never commit `dev_assets`, `target`, `node_modules`, secrets or `pm/inbox`.
