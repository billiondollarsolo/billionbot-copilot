# bds-copilot-claw

A personal AI assistant powered by the [GitHub Copilot SDK](https://github.com/github/copilot-sdk), accessible via Telegram. Supports multiple named agents (personas), global agent skills, and MCP server integration.

## Features

- **Multiple agents** — define personas in `agents/`, switch between them from Telegram without resetting the session
- **Agent skills** — drop `SKILL.md` folders into `skills/` to teach the AI new capabilities
- Full conversation history — persistent within a session, resumable across restarts
- Custom tools: `get_current_datetime`, `set_reminder`, `run_shell_command`
- MCP server integration — global (`mcp-servers.json`) and per-agent
- Interactive permission approval via Telegram inline keyboard
- Streaming responses with typewriter effect
- Single-user whitelist (private bot)

## Prerequisites

- Node.js ≥ 20
- `gh` CLI installed and authenticated: `gh auth login`
- A Telegram bot token from [@BotFather](https://t.me/BotFather)
- Your Telegram user ID (message [@userinfobot](https://t.me/userinfobot))

## Setup

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Edit .env and fill in TELEGRAM_BOT_TOKEN and TELEGRAM_ALLOWED_USER_ID

# 3. (Optional) Set default agent
# Add DEFAULT_AGENT=bds1 to .env (must match a directory name in agents/)

# 4. Run
npm run dev
```

## Bot Commands

| Command | Description |
|---------|-------------|
| (any text) | Chat with your AI assistant |
| `/agent` | List agents and switch between them (inline keyboard) |
| `/agent <name>` | Switch directly to a named agent |
| `/reset` | Start a fresh conversation (re-applies default agent) |
| `/tools` | List available custom tools |
| `/mcp` | List configured MCP servers |
| `/model <name>` | Switch model (takes effect on next `/reset`) |
| `/help` | Show this command list |

## Agents

Agents are named personas stored in the `agents/` directory. Each agent is a subdirectory containing an `AGENT.md` file and optional config files.

### Creating an agent

```
agents/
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
- **`/agent <name>`** — switch directly, e.g. `/agent bds1`
- **`/agent default`** — deselect and return to the built-in Copilot agent

Agent switching takes effect immediately on the next message. The active agent persists until you switch again or `/reset`.

### Setting a default agent

Add to `.env`:

```
DEFAULT_AGENT=bds1
```

This agent is automatically selected on every startup and after every `/reset`.

## Skills

Skills are folders of instructions that the AI loads when relevant. Place them in `skills/`:

```
skills/
  my-skill/
    SKILL.md
    optional-script.sh
```

**`SKILL.md` format:**

```markdown
---
name: my-skill
description: What this skill does and when Copilot should use it.
---

Instructions for the AI here...
```

Skills are session-level (loaded for all agents). To use a skill explicitly, include its name in your message: `use the /my-skill skill to...`

Community skills: [github/awesome-copilot](https://github.com/github/awesome-copilot)

## MCP Servers

### Global MCP servers

Edit `mcp-servers.json` — available to all agents:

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

Add `agents/<name>/mcp-servers.json` with the same format. These are only available when that agent is active.

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `TELEGRAM_BOT_TOKEN` | ✅ | — | Token from @BotFather |
| `TELEGRAM_ALLOWED_USER_ID` | ✅ | — | Your numeric Telegram user ID |
| `COPILOT_MODEL` | No | `gpt-5.2-codex` | Copilot model name |
| `DEFAULT_AGENT` | No | — | Agent name to auto-select on startup (must match a directory in `agents/`) |
