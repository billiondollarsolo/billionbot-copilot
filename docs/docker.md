# Docker

The recommended way to run billionbot in production. The image is multi-stage (build + slim runtime), includes Chromium for browser automation, and persists all data on the host.

## Prerequisites

- [Docker](https://docs.docker.com/get-docker/) with the Compose plugin (`docker compose`)
- A Telegram bot token (from [@BotFather](https://t.me/BotFather))
- Your Telegram user ID (from [@userinfobot](https://t.me/userinfobot))
- A GitHub personal access token with Copilot access

## Setup

```bash
# 1. Create required host directory
mkdir -p ./billionbot/workspace

# 2. Configure environment
cp .env.example .env
# Edit .env and fill in:
#   TELEGRAM_BOT_TOKEN
#   TELEGRAM_ALLOWED_USER_ID
#   GH_TOKEN

# 3. Start
docker compose up -d

# 4. Check logs
docker compose logs -f
```

## Environment variables

All configuration lives in `.env`. See [the full env var reference](../README.md#environment-variables) for all options.

Minimum required:

| Variable | Description |
|----------|-------------|
| `TELEGRAM_BOT_TOKEN` | Token from @BotFather |
| `TELEGRAM_ALLOWED_USER_ID` | Your numeric Telegram user ID |
| `GH_TOKEN` | GitHub PAT — authenticates `gh` CLI and Copilot SDK directly |

## Volumes

| Host path | Container path | Purpose | Mode |
|-----------|---------------|---------|------|
| `./billionbot/` | `/billionbot/` | All runtime data: SQLite DB, skills, agents, workspace, MCP config | read-write |

The entire `billionbot/` directory is mounted as a single read-write bind mount. Hot-reload on `/reset` or container restart — **no image rebuild needed** when you edit agents, skills, or `mcp-servers.json`.

## Useful commands

```bash
# Start in background
docker compose up -d

# View logs (live)
docker compose logs -f

# Restart (picks up agent/skill/config edits)
docker compose restart

# Stop
docker compose down

# Rebuild after code changes
docker compose up -d --build

# Open a shell inside the container
docker compose exec billionbot bash

# Check running processes
docker compose ps
```

## The multi-stage build

The `Dockerfile` uses three stages:

| Stage | Base | Purpose |
|-------|------|---------|
| `deps` | `node:20-bookworm` | Install npm deps + compile native modules + download Chromium |
| `build` | `deps` | Run `tsc` to compile TypeScript |
| `production` | `node:20-bookworm-slim` | Slim runtime image with only what's needed |

The production image copies only:
- `dist/` (compiled JS)
- `node_modules/` (production deps including native `better-sqlite3`)
- Playwright Chromium binary from `deps` stage
- `agents/`, `skills/`, `mcp-servers.json` (overridden by bind mounts at runtime)

## GH_TOKEN and authentication

`GH_TOKEN` serves two purposes:

1. **`gh` CLI authentication** — `gh` reads `GH_TOKEN` natively, so no `~/.config/gh/` mount is needed
2. **Direct Copilot SDK auth** — if `GH_TOKEN` is set, it's passed directly to `CopilotClient({ githubToken })`, bypassing `gh auth` entirely

Required scopes: `read:user`, `copilot`. [Generate a token here](https://github.com/settings/tokens).

## Updating

```bash
# Pull latest code
git pull

# Rebuild and restart
docker compose up -d --build
```

## Data backup

All persistent state is in `./billionbot/db.sqlite`. Back it up like any SQLite file:

```bash
cp ./billionbot/db.sqlite ./billionbot/db.sqlite.backup
```

Or use SQLite's online backup:
```bash
sqlite3 ./billionbot/db.sqlite ".backup ./billionbot/db.backup.sqlite"
```

## Troubleshooting

See [troubleshooting.md](./troubleshooting.md) for common issues.
