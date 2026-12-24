# Project Manager

An AI project manager that keeps each project's spec as its single source of truth.

## What it does
- One place to manage several projects at once
- A per-project inbox: type, paste, or talk
- Keeps each project's spec and decisions in sync with what you tell it
- Hands coding work to AI agents (Claude Code, GitHub Copilot CLI) and shows you the result to approve

## Status
Early development. Work in progress.

## Development notes
- Needs Rust (latest stable), Node.js 20 or newer, and pnpm 8 or newer.
- Extra tools: `cargo install cargo-watch` and `cargo install sqlx-cli`.
- Install dependencies with `pnpm i`, then start the dev server with `pnpm run dev`.
- Useful settings: `PORT` (server port), `HOST` (default 127.0.0.1), `VK_ALLOWED_HOSTS` (extra hostnames you open it through, such as a Tailscale name), `VK_ALLOWED_ORIGINS` (needed behind a reverse proxy or custom domain).
- Analytics are off unless the PostHog keys are set.
- The original build-from-source notes only cover macOS. Windows is not verified yet. Development and hosting notes from the original project are in UPSTREAM-README.md.

## Credits
This project is a modified version of [Vibe Kanban](https://github.com/BloopAI/vibe-kanban) by BloopAI. The changes include the Project Manager name and icon, a My Projects page and a per-project inbox that sends messages to Claude Code.

Vibe Kanban is licensed under the Apache License 2.0, and so is this modified version. See the [LICENSE](LICENSE) file. This project is not affiliated with or endorsed by BloopAI.
