# Notes from the original project

These development, settings and hosting notes come from the README of [Vibe Kanban](https://github.com/BloopAI/vibe-kanban) by BloopAI, the project this one is a modified version of. See [README.md](README.md) for this project.

## Development

### Prerequisites

- [Rust](https://rustup.rs/) (latest stable)
- [Node.js](https://nodejs.org/) (>=20)
- [pnpm](https://pnpm.io/) (>=8)

Additional development tools:
```bash
cargo install cargo-watch
cargo install sqlx-cli
```

Install dependencies:
```bash
pnpm i
```

### Running the dev server

```bash
pnpm run dev
```

This will start the backend and web app. A blank DB will be copied from the `dev_assets_seed` folder.

### Building the web app

To build just the web app:

```bash
cd packages/local-web
pnpm run build
```

### Build from source (macOS)

1. Run `./local-build.sh`
2. Test with `cd npx-cli && node bin/cli.js`

### Environment Variables

The following environment variables can be configured at build time or runtime:

| Variable | Type | Default | Description |
|----------|------|---------|-------------|
| `PORT` | Runtime | Auto-assign | **Production**: Server port. **Dev**: Frontend port (backend uses PORT+1) |
| `BACKEND_PORT` | Runtime | `0` (auto-assign) | Backend server port (dev mode only, overrides PORT+1) |
| `FRONTEND_PORT` | Runtime | `3000` | Frontend dev server port (dev mode only, overrides PORT) |
| `HOST` | Runtime | `127.0.0.1` | Backend server host |
| `MCP_HOST` | Runtime | Value of `HOST` | MCP server connection host (use `127.0.0.1` when `HOST=0.0.0.0` on Windows) |
| `MCP_PORT` | Runtime | Value of `BACKEND_PORT` | MCP server connection port |
| `DISABLE_WORKTREE_CLEANUP` | Runtime | Not set | Disable all git worktree cleanup including orphan and expired workspace cleanup (for debugging) |
| `VK_ALLOWED_ORIGINS` | Runtime | Not set | Comma-separated list of origins that are allowed to make backend API requests (e.g., `https://my-vibekanban-frontend.com`) |
| `VK_ALLOWED_HOSTS` | Runtime | Not set | Comma-separated list of hostnames you open Vibe Kanban through, besides `localhost`, `*.localhost` and IP addresses (e.g., `mybox.lan,vk.example.com`). Requests with any other `Host` header get 403 |

**Build-time variables** must be set when running `pnpm run build`. **Runtime variables** are read when the application starts.

#### Self-Hosting with a Reverse Proxy or Custom Domain

When running Vibe Kanban behind a reverse proxy (e.g., nginx, Caddy, Traefik) or on a custom domain, you must set the `VK_ALLOWED_ORIGINS` environment variable. Without this, the browser's Origin header won't match the backend's expected host, and API requests will be rejected with a 403 Forbidden error.

Set it to the full origin URL(s) where your frontend is accessible:

```bash
# Single origin
VK_ALLOWED_ORIGINS=https://vk.example.com

# Multiple origins (comma-separated)
VK_ALLOWED_ORIGINS=https://vk.example.com,https://vk-staging.example.com
```

#### Opening Vibe Kanban by Hostname

To protect against [DNS rebinding](https://en.wikipedia.org/wiki/DNS_rebinding), the server only answers requests whose `Host` header is `localhost`, a `*.localhost` name, an IP address, or a hostname you allowed. Hostnames in `VK_ALLOWED_ORIGINS` and a hostname set as `HOST` are allowed automatically.

If you open Vibe Kanban through any other hostname (for example a LAN name like `mybox.lan`, a Tailscale name, or a Cloudflare Tunnel or ngrok URL), add it to `VK_ALLOWED_HOSTS`. Otherwise every request gets 403 with a message that names this variable.

```bash
VK_ALLOWED_HOSTS=mybox.lan,vk.example.com
```

Ports are ignored. Opening Vibe Kanban by IP address (for example `http://192.168.1.20:8080` with `HOST=0.0.0.0`) needs no configuration.
