# billionbot-copilot

A personal AI assistant built by me, [MJ](https://github.com/mjtechguy), as part of the [Billion Dollar Solo](https://github.com/billiondollarsolo) project. BillionBot Copilot is powered by the [GitHub Copilot SDK](https://github.com/github/copilot-sdk), accessible via Telegram. Supports multiple named agents (personas), persistent long-term memory, auto model routing, browser automation, agent skills, and MCP server integration.

## Warning

Consider this an early prototype and not production-ready. The assistant can execute powerful tools and commands, so only run it if you understand the code and trust it with your system. Always review its suggestions before allowing it to execute any actions.

I just made it today (March 16, 2026) so it’s very rough around the edges, but I’m excited to iterate on it and add more features. And also, since it was just born, it's hasn't really been tested extensively. Contributions welcome!

## Features

- **Long-term memory** — the assistant remembers preferences, facts, projects, people, and routines across sessions using SQLite; use `/memory` to inspect what it knows
- **Auto model routing** — automatically picks fast/standard/premium model per message via a GPT-4.1 classifier; no manual switching needed for most cases
- **Multiple agents** — define personas in `billionbot/agents/`, switch between them from Telegram without resetting the session
- **Agent skills** — drop `SKILL.md` folders into `billionbot/skills/` to teach the AI new workflows
- **Browser automation** — 8 Playwright-based tools: navigate, snapshot, click, fill, screenshot, eval, extract text, close
- **Message queue** — concurrent messages are serialised; no duplicate responses or race conditions
- **Conversation logging** — every turn logged to SQLite for context continuity
- **Cancellation** — `/cancel` aborts an in-progress request instantly
- **MarkdownV2 formatter** — all responses properly escaped before sending; long responses chunked at 4096 chars
- **Persistent session** — session ID stored in SQLite, survives restarts
- Full tool set: `get_current_datetime`, `set_reminder`, `run_shell_command`, `remember`, `recall`, `forget`, `switch_model`, `learn_skill` + 8 browser tools
- MCP server integration — global (`mcp-servers.json`) and per-agent
- Interactive permission approval via Telegram inline keyboard
- Typing indicator while generating responses
- Single-user whitelist (private bot)
- Process guards — unhandled rejections and uncaught exceptions are logged, never crash the bot

## Running billionbot

Three ways to run it. Pick one.

### Option A — Dev mode (native, no build step)

Best for: local development, trying it out.

**Prerequisites:** Node.js ≥ 20, a Telegram bot token, your Telegram user ID, a GitHub PAT with Copilot access.

```bash
# 1. First-time setup (checks prereqs, installs deps, seeds .env)
./setup.sh

# 2. Fill in your credentials
nano .env   # set TELEGRAM_BOT_TOKEN, TELEGRAM_ALLOWED_USER_ID, GH_TOKEN

# 3. Start
npm run dev
```

> **Linux browser tools:** Playwright Chromium requires system libs. If browser tools fail:
> ```bash
> sudo apt-get install -y libnspr4 libnss3 libatk1.0-0t64 libdbus-1-3 libatspi2.0-0t64 \
>   libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libxkbcommon0 libasound2t64
> ```

---

### Option B — Native daemon (pm2, persistent)

Best for: running on a server or home machine without Docker. Survives reboots and crashes.

```bash
# 1. First-time setup
./setup.sh
nano .env   # fill in credentials

# 2. Build
npm run build

# 3. Install pm2 and start
npm install -g pm2
pm2 start ecosystem.config.cjs

# 4. Persist across reboots
pm2 save
pm2 startup   # run the command it prints

# Useful commands
pm2 logs billionbot      # tail logs
pm2 restart billionbot   # restart (after npm run build or .env changes)
pm2 status               # show running processes
```

Full pm2 guide: [docs/setup.md](docs/setup.md)

---

## Bot Commands

| Command | Description |
|---------|-------------|
| _(any text)_ | Chat with your AI assistant |
| `/help` | Show this command list |
| `/reset` | Start a fresh conversation (clears history, re-applies default agent) |
| `/cancel` | Cancel the current in-progress request |
| `/agent` | List agents and switch between them (inline keyboard) |
| `/agent <name>` | Switch directly to a named agent |
| `/skills` | List all loaded skills from `billionbot/skills/` |
| `/skills <name>` | Show full description for a specific skill |
| `/usage` | Show token usage, message stats, memory count, and model routing |
| `/memory` | View everything the assistant has remembered about you |
| `/tools` | List available custom tools |
| `/mcp` | List configured MCP servers |
| `/model <name>` | Manually override model (auto-router still active unless disabled) |

## Memory System

The assistant proactively remembers things you tell it. Memory is stored in `billionbot/db.sqlite` and loaded into every conversation.

**Memory categories:**

| Category | What gets stored |
|----------|-----------------|
| `preference` | How you like things done (code style, language, tone) |
| `fact` | Facts about you or your setup |
| `project` | Active projects, goals, tech stack |
| `person` | People you mention and relevant context |
| `routine` | Recurring workflows or habits |

**From Telegram:**

- `/memory` — view all stored memories grouped by category
- Ask naturally: "remember that I prefer TypeScript strict mode" — the assistant calls `remember` automatically
- "Do you remember my preferred editor?" — triggers `recall`
- "Forget that I use VSCode" — triggers `forget` with the memory ID

**Tools the assistant uses internally:**

```
remember(category, content)  → stores a new memory
recall(keyword?, category?)  → searches memories
forget(id)                   → deletes a memory by ID
```

## Auto Model Routing

Every message is automatically classified and routed to the best model:

| Tier | Model | Used for |
|------|-------|---------|
| `fast` | `gpt-4.1` | Greetings, simple yes/no, acknowledgments, casual chat |
| `standard` | `claude-sonnet-4.6` | Coding, file ops, tool usage, moderate reasoning |
| `premium` | `claude-opus-4.6` | Architecture, deep analysis, complex debugging |

**Override rules** route specific topics regardless of tier (e.g. UI/design tasks → always premium).

**Cooldown:** the router won't switch models more than once per 2 messages to avoid thrashing.

To manually pin a model for the session:
```
/model claude-opus-4.6
```

## Agents

Agents are named personas stored in `billionbot/agents/`. Each agent is a subdirectory containing an `AGENT.md` file and optional config files.

### Creating an agent

```
billionbot/agents/
  my-agent/
    AGENT.md           ← required: persona and instructions
    mcp-servers.json   ← optional: MCP servers specific to this agent
    tools.json         ← optional: tool whitelist (null = all tools)
```

**`AGENT.md` format:**

```markdown
# Display Name
> Short description shown in the /agent picker (optional)

Your full system prompt goes here. This is what the AI reads as its
identity and instructions for every conversation.
```

**`tools.json`** — restrict which tools the agent can use:

```json
["get_current_datetime", "set_reminder"]
```

Use `null` (or omit the file) to allow all tools.

**`mcp-servers.json`** — add MCP servers scoped to this agent only:

```json
[
  {
    "name": "my-server",
    "type": "local",
    "command": "node",
    "args": ["/path/to/server.js"],
    "tools": ["tool1", "tool2"]
  }
]
```

### Switching agents from Telegram

- **`/agent`** — opens an inline keyboard listing all available agents. Tap one to switch instantly (no reset needed). A ✅ marks the currently active agent.
- **`/agent <name>`** — switch directly, e.g. `/agent billionbot`
- **`/agent default`** — deselect and return to the built-in Copilot agent

Agent switching takes effect immediately on the next message. The active agent persists until you switch again or `/reset`.

### Setting a default agent

Add to `.env`:

```
DEFAULT_AGENT=billionbot
```

This agent is automatically selected on every startup and after every `/reset`.

## Skills

Skills are folders of instructions that the AI loads when relevant. All skills live in `billionbot/skills/` — both shipped defaults and your own:

| Directory | Source | Purpose |
|-----------|--------|---------|
| `billionbot/skills/` | Shipped + personal | Ships with the bot; add your own alongside |

### Bundled skills

| Skill | Description |
|-------|-------------|
| `bdstack` | Built-in browser automation via Playwright (`browser_*` tools) |
| `design-an-interface` | Design It Twice — parallel sub-agents generate multiple interface shapes |
| `document-release` | Post-ship: update docs, CHANGELOG, and README to match what shipped |
| `edit-article` | Edit/improve any document — restructure sections, tighten prose |
| `grill-me` | Relentless pre-build interrogation until the plan is solid |
| `improve-codebase-architecture` | Find shallow modules and propose deep-module refactors as RFCs |
| `plan-ceo-review` | CEO/founder-mode review: scope expansion, 10-star product thinking |
| `plan-eng-review` | Eng manager review: architecture, data flow, edge cases, test coverage |
| `prd-to-issues` | Convert a PRD to GitHub issues with HITL/AFK labels and dep ordering |
| `prd-to-plan` | Convert a PRD to `./plans/<feature>.md` with tracer-bullet vertical slices |
| `qa-fix` | Systematic QA testing with iterative bug fixes and before/after health scores |
| `qa-only` | Report-only QA: health score, screenshots, repro steps — no fixes |
| `request-refactor-plan` | Interview-driven refactor RFC with Fowler-style tiny commits |
| `retro` | Weekly retrospective: commit history, per-person highlights, wins, improvements |
| `review` | Pre-landing PR review: SQL safety, LLM trust boundaries, side effects |
| `ship` | Ship workflow: merge, test, bump version, update CHANGELOG, push, create PR |
| `tdd` | Test-driven development with red-green-refactor and tracer-bullet slices |
| `triage-issue` | Investigate a bug, find root cause, create a GitHub issue with fix plan |
| `write-a-prd` | Interview → codebase explore → full Product Requirements Document |
| `write-a-skill` | Create a new billionbot skill with proper format and routing triggers |

### Creating a skill

**Option 1 — Ask the assistant:**
> "Save a skill called code-review that does X"

The `learn_skill` tool creates `billionbot/skills/code-review/SKILL.md` automatically.

**Option 2 — Manually:**

```
billionbot/skills/
  my-skill/
    SKILL.md
```

**`SKILL.md` format:**

```markdown
---
name: my-skill
description: What this skill does and when Copilot should use it.
---

Instructions for the AI here...
```

Use `/skills` to verify it loaded.

Community skills: [github/awesome-copilot](https://github.com/github/awesome-copilot)

## Browser Tools

The assistant can control a browser (Chromium via Playwright):

| Tool | What it does |
|------|-------------|
| `browser_navigate` | Go to a URL |
| `browser_snapshot` | Accessibility tree snapshot of current page |
| `browser_click` | Click an element by selector |
| `browser_fill` | Fill an input field |
| `browser_screenshot` | Take a screenshot (base64) |
| `browser_eval` | Run JavaScript on the page |
| `browser_text` | Extract visible text content |
| `browser_close` | Close the browser |

The browser starts lazily on first use and is shared across tool calls in a session. `/reset` closes and reopens it.

## MCP Servers

### Global MCP servers

Edit `billionbot/mcp-servers.json` — available to all agents:

```json
[
  {
    "name": "my-server",
    "type": "local",
    "command": "node",
    "args": ["/path/to/mcp-server.js"],
    "tools": ["tool1", "tool2"]
  }
]
```

### Per-agent MCP servers

Add `billionbot/agents/<name>/mcp-servers.json` with the same format. These are only available when that agent is active.

## Data & Storage

All data lives in `billionbot/`:

| Path | Contents | Git |
|------|----------|-----|
| `billionbot/agents/` | Agent personas (shipped + custom) | ✅ tracked |
| `billionbot/skills/` | Skills (shipped + custom) | ✅ tracked |
| `billionbot/mcp-servers.json` | MCP server config | ✅ tracked |
| `billionbot/db.sqlite` | Session state, memories, conversation log | 🚫 gitignored |
| `billionbot/workspace/` | AI-generated files, shell working dir | 🚫 gitignored |

The `run_shell_command` tool defaults to `billionbot/workspace/`.

### Option C — Docker (recommended for servers)

Multi-stage image: includes Chromium, gh CLI, and all runtime deps. One bind mount for all data.

**Prerequisites:** [Docker](https://docs.docker.com/get-docker/) with the Compose plugin.

```bash
# 1. Ensure the workspace directory exists (gitignored, bind-mounted in Docker)
mkdir -p ./billionbot/workspace

# 2. Configure environment
cp .env.example .env
# Edit .env and fill in:
#   TELEGRAM_BOT_TOKEN, TELEGRAM_ALLOWED_USER_ID, GH_TOKEN

# 3. Start
docker compose up -d
```

**Volume:**

| Host path | Container path | Purpose |
|-----------|---------------|---------|
| `./billionbot/` | `/billionbot/` | Everything: agents, skills, config, DB, workspace |

The bot uses Telegram long polling (outbound-only) — no ports need to be exposed.

**Useful commands:**

```bash
docker compose logs -f              # tail logs
docker compose restart              # restart (picks up agent/skill edits)
docker compose down                 # stop
docker compose up -d --build        # rebuild after code changes
```

Full Docker guide: [docs/docker.md](docs/docker.md)

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `TELEGRAM_BOT_TOKEN` | ✅ | — | Token from @BotFather |
| `TELEGRAM_ALLOWED_USER_ID` | ✅ | — | Your numeric Telegram user ID |
| `GH_TOKEN` | ✅ (Docker) | — | GitHub PAT with Copilot access (scopes: `read:user`, `copilot`). Serves two purposes: authenticates the `gh` CLI in Docker, **and** is passed directly to the Copilot SDK to bypass `gh auth` entirely. [Generate here](https://github.com/settings/tokens) |
| `COPILOT_MODEL` | No | `gpt-5.4` | Starting model (auto-router may override) |
| `DEFAULT_AGENT` | No | — | Agent name to auto-select on startup |
| `ROUTER_ENABLED` | No | `true` | Set `false` to disable auto-routing entirely |
| `ROUTER_MODEL_FAST` | No | `gpt-4.1` | Model for the fast tier (greetings, casual) |
| `ROUTER_MODEL_STANDARD` | No | `claude-sonnet-4.6` | Model for the standard tier (coding, tools) |
| `ROUTER_MODEL_PREMIUM` | No | `claude-opus-4.6` | Model for the premium tier (architecture, deep analysis) |
| `ROUTER_CLASSIFIER_MODEL` | No | `gpt-4.1` | Model used to classify each message into a tier |
| `ROUTER_COOLDOWN` | No | `2` | Min messages before the router can switch tiers again |
| `BILLIONBOT_HOME` | No | `/billionbot` (Docker) / `./billionbot` (local) | Root directory for all bot data (agents, skills, DB, workspace) |
| `LOG_MAX_TURNS` | No | `200` | Max conversation turns kept in SQLite |
| `WORKSPACE_DIR` | No | `BILLIONBOT_HOME/workspace` | Override the AI workspace/shell working directory |

## Future Plans (?)

Things I may add in the future as I continue to build in public:

- [ ] Add more bundled skills: system monitoring, personal assistant, learning companion, etc.
- [ ] Add more agents: CEO/founder, engineering manager, designer, customer support, etc.
- [ ] Integrate Obsidian integration for richer memory management and retrieval
- [ ] Add a web dashboard for managing agents, skills, and viewing logs
- [ ] Add more communication channels: Slack, Discord, etc
- [ ] Add cron scheduling for proactive tasks and reminders


## Development Notes and Acknowledgements

- Built entirely with Copilot CLI and Sonnet 4.6 on high.
- Inspired by Burke Holland https://x.com/burkeholland/status/2033567646847807740?s=20
- Integrated key designed from Burke Hollands Max: https://github.com/burkeholland/max
- Skills adapted from:
  - Garry Tan's GStack: https://github.com/garrytan/gstack
  - Matt Pocock's Claude Skills: https://github.com/mattpocock/skills


## Links

Follow along on the journey of building a $1B company solo with AI:

- Billion Dollar Solo X: [@blndollarsolo](https://x.com/blndollarsolo)
- MJ's X: [@mjtechguy](https://x.com/mjtechguy)