# Plan: sends working at the same time

Date: 2026-12-23. Nothing here is built yet. The owner chose: do it the way Claude Code does.

## What Claude Code does
- Each session gets its own checkout and branch (`claude --worktree <name>`).
- Its docs describe no automatic merge of two changes to the same file.

## So
1. Each send runs in its own Git worktree.
2. When it finishes, its branch is merged back into the project.
3. On a conflict, a Claude run reads both requests and both changes, combines them and tests.
4. It asks the owner only when two requests contradict each other.

## Watch out for
- A project without Git keeps the shared folder.
- Files Git ignores are not copied into a worktree.
- Binary files cannot be combined.
