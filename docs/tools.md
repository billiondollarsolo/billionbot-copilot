# Built-in Tools

billionbot exposes a set of custom tools to the AI. The AI calls these automatically during a conversation — you don't invoke them directly. Use `/tools` in Telegram to see which tools are available to the current agent.

---

## Core tools

### `get_current_datetime`
Returns the current date and time.

**When the AI uses it:** Any question involving "now", "today", "what time", scheduling, or temporal reasoning.

---

### `set_reminder`
Schedule a Telegram message to be sent after a delay.

**Parameters:**
- `message` — the reminder text to send
- `delaySeconds` — how many seconds to wait

**When the AI uses it:** "Remind me in 30 minutes to...", "ping me when...", "set a reminder for..."

The AI confirms the message and timing with you before scheduling.

---

### `run_shell_command`
Execute a shell command and return its output.

**Parameters:**
- `command` — the shell command to run
- `cwd` — working directory (optional, defaults to `billionbot/workspace/`)

**Output limit:** 10,000 characters (truncated if exceeded).
**Timeout:** 30 seconds.

**When the AI uses it:** File operations, running scripts, git commands, reading files, installing packages, checking system state.

The AI confirms destructive commands before running them.

> **Default working directory:** `billionbot/workspace/` (`/billionbot/workspace` in Docker). Override with the `cwd` parameter or set `WORKSPACE_DIR` in `.env`.

---

### `switch_model`
Change the active Copilot model for the current session.

**Parameters:**
- `model` — model identifier string

**When the AI uses it:** Rarely, and only if you explicitly ask it to switch. Prefer `/model` from Telegram.

---

### `learn_skill`
Create a new skill and save it to `billionbot/skills/`.

**Parameters:**
- `name` — skill identifier (lowercase, no spaces, e.g. `code-review`)
- `description` — one-line description of when to use this skill
- `prompt` — the full instructions for the AI

**When the AI uses it:** "Save a skill called...", "teach yourself how to...", "create a skill that..."

---

## Memory tools

### `remember`
Store a new memory.

**Parameters:**
- `category` — one of: `preference`, `fact`, `project`, `person`, `routine`
- `content` — what to remember

**When the AI uses it:** Proactively, when you share something worth retaining — preferences, facts about yourself, active projects, people you mention.

---

### `recall`
Search stored memories.

**Parameters:**
- `keyword` — optional search term
- `category` — optional category filter

**When the AI uses it:** When context from past sessions would be relevant, or when you ask "do you remember..."

---

### `forget`
Delete a memory by ID.

**Parameters:**
- `id` — memory ID from `recall` results

**When the AI uses it:** "Forget that I use VSCode", "remove that preference"

---

## Browser tools

The AI controls a headless Chromium browser via Playwright. The browser starts lazily on first use and is shared across all tool calls in a session. `/reset` closes and reopens it.

### `browser_navigate`
Navigate to a URL.

**Parameters:** `url`

---

### `browser_snapshot`
Get the accessibility tree of the current page as structured text. More useful than HTML for understanding page structure.

---

### `browser_click`
Click an element by CSS selector.

**Parameters:** `selector`

---

### `browser_fill`
Fill an input field.

**Parameters:** `selector`, `value`

---

### `browser_screenshot`
Take a screenshot of the current page. Returns base64-encoded PNG.

---

### `browser_eval`
Run JavaScript on the current page and return the result.

**Parameters:** `script`

---

### `browser_text`
Extract all visible text content from the current page.

---

### `browser_close`
Close the browser. The next browser tool call will open a fresh instance.

---

## MCP tools

Any tools registered via MCP servers (global `mcp-servers.json` or per-agent) are also available. Use `/mcp` to see which MCP servers are loaded and `/tools` for the full tool list including MCP tools.

---

## Tool permissions

Some tools trigger an inline keyboard approval prompt in Telegram before executing. This is controlled by the permission handler — you approve or deny each request. Approvals are per-session and not persisted.
