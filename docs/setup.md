# Native Setup Guide

Running billionbot directly on your machine (without Docker). Good for development and for servers where you're comfortable managing a Node.js process.

## Prerequisites

| Requirement | Version | Notes |
|-------------|---------|-------|
| [Node.js](https://nodejs.org) | ≥ 20 | Install via [nvm](https://github.com/nvm-sh/nvm) or official installer |
| npm | bundled with Node | — |
| [gh CLI](https://cli.github.com) | any | Optional if you set `GH_TOKEN` in `.env` |
| python3 | any | Optional — only needed for Python MCP servers |
| Playwright system libs | — | Linux only; see [browser tools](#browser-tools-linux) |

## First-time setup

Run the setup script. It checks prerequisites, installs Node dependencies, seeds your `.env`, and creates the workspace directory.

```bash
./setup.sh
```

The script is idempotent — safe to re-run at any time.

### What it does

1. Verifies Node.js ≥ 20 and npm
2. Warns if `gh` CLI or `python3` is not found
3. Runs `npm install` (compiles native modules, downloads Playwright Chromium)
4. Copies `.env.example` → `.env` (skips if `.env` already exists)
5. Creates `billionbot/workspace/`
6. Prints next steps

### Manual setup (Windows or if you prefer)

```powershell
npm install
copy .env.example .env
# Fill in .env
mkdir billionbot\workspace
```

## Configure `.env`

Open `.env` and set at minimum:

```dotenv
TELEGRAM_BOT_TOKEN=        # from @BotFather
TELEGRAM_ALLOWED_USER_ID=  # your numeric Telegram user ID
GH_TOKEN=                  # GitHub PAT with Copilot access
```

Full env var reference: see `README.md` → Environment Variables.

## Running the bot

### Option A — Dev mode

No build step. Uses `tsx` to run TypeScript directly. Restarts on uncaught exceptions.

```bash
npm run dev
```

Good for: local development, testing changes to agents/skills.

### Option B — Production mode (build + start)

Build TypeScript to JavaScript, then run with bare Node.

```bash
npm run build
npm start
```

This exits when the terminal closes. Use pm2 (below) to keep it running.

### Option C — Persistent daemon with pm2

[pm2](https://pm2.keymetrics.io/) keeps the process alive across crashes and reboots. The `ecosystem.config.cjs` at the project root is pre-configured.

```bash
# One-time: build the app
npm run build

# One-time: install pm2 globally
npm install -g pm2

# Start billionbot
pm2 start ecosystem.config.cjs

# Save the process list (so it survives reboots)
pm2 save

# Generate and enable the startup script (run the command pm2 prints)
pm2 startup
```

#### Common pm2 commands

```bash
pm2 status                # show all managed processes
pm2 logs billionbot       # tail logs (Ctrl+C to stop)
pm2 logs billionbot --lines 200   # last 200 log lines
pm2 restart billionbot    # restart (picks up new .env values)
pm2 stop billionbot       # stop without removing
pm2 delete billionbot     # remove from pm2
pm2 monit                 # live dashboard
```

#### pm2 log files

Stored in `~/.pm2/logs/`:
- `billionbot-out.log` — stdout
- `billionbot-error.log` — stderr

Rotate logs to prevent them growing unbounded:
```bash
pm2 install pm2-logrotate
```

## Upgrading

```bash
git pull
npm install
npm run build
pm2 restart billionbot    # if using pm2
# or: npm run dev          # if using dev mode
```

Agents, skills, and `mcp-servers.json` in `billionbot/` are live-reloaded on `/reset` — no restart needed for persona or skill edits.

## Browser tools (Linux)

Playwright Chromium requires system libraries. Install them on Debian/Ubuntu:

```bash
sudo apt-get install -y \
  libnspr4 libnss3 libatk1.0-0t64 libatk-bridge2.0-0t64 \
  libcups2 libdbus-1-3 libdrm2 libxkbcommon0 \
  libxcomposite1 libxdamage1 libxfixes3 libxrandr2 \
  libgbm1 libasound2t64 libatspi2.0-0t64 \
  libx11-xcb1 libxcb-dri3-0 libxshmfence1 libgtk-3-0 \
  fonts-liberation ca-certificates
```

Or run the Playwright dependency installer:
```bash
npx playwright install-deps chromium
```

On macOS, Chromium system dependencies are handled automatically.

## Authenticating the gh CLI

If you're **not** using `GH_TOKEN` in your `.env`:

```bash
gh auth login
# Choose GitHub.com → HTTPS → paste a PAT with `read:user,copilot` scopes
```

Verify authentication:
```bash
gh auth status
```

If both `GH_TOKEN` is set and `gh auth` is configured, `GH_TOKEN` takes precedence (it's passed directly to the Copilot SDK).

## Data location

All runtime data lives in `billionbot/`:

| Path | Contents | Git |
|------|----------|-----|
| `billionbot/agents/` | Agent personas | ✅ tracked |
| `billionbot/skills/` | Agent skills | ✅ tracked |
| `billionbot/mcp-servers.json` | MCP server config | ✅ tracked |
| `billionbot/db.sqlite` | Memories, logs, session | 🚫 gitignored |
| `billionbot/workspace/` | AI-generated files | 🚫 gitignored |

Back up `billionbot/db.sqlite` to preserve memories and conversation history.

## Troubleshooting

**`Error: Cannot find module 'dist/index.js'`**
You need to build first: `npm run build`

**`Error: TELEGRAM_BOT_TOKEN is not set`**
Edit `.env` and fill in the required variables.

**Bot starts but doesn't respond**
Check `TELEGRAM_ALLOWED_USER_ID` — it must be your numeric Telegram user ID (not a username). Get it from [@userinfobot](https://t.me/userinfobot).

**`gh auth token: not logged in`**
Either run `gh auth login` or set `GH_TOKEN` in `.env`.

**Browser tools fail**
Install Playwright system dependencies (see [Browser tools](#browser-tools-linux)).

**pm2 shows `errored` status**
Check logs: `pm2 logs billionbot`. Common causes: missing `.env`, bad `GH_TOKEN`, `dist/` not built.

For more, see [docs/troubleshooting.md](troubleshooting.md).
