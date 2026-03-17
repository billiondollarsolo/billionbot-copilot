# Agents

Agents are named personas — each is a directory under `billionbot/agents/` containing an `AGENT.md` system prompt and optional config files. Switching agents changes how the AI thinks and what tools it has access to, without starting a new session.

## Directory structure

```
billionbot/
  agents/
    billionbot/
      AGENT.md           ← required
      mcp-servers.json   ← optional: MCP servers only available to this agent
      tools.json         ← optional: tool whitelist (null or omit = all tools)
```

## AGENT.md format

```markdown
# Display Name
> Short description shown in the /agent picker (one line, optional)

Full system prompt. This is what the AI reads as its identity and instructions
for every conversation while this agent is active.
```

The `# Display Name` heading becomes the agent's display name in `/agent` output. The `>` blockquote is shown as a subtitle in the picker.

## tools.json

Restrict which tools the agent can use. Provide an array of tool names:

```json
["get_current_datetime", "set_reminder", "remember", "recall"]
```

Omit the file or set it to `null` to allow all tools.

Tool names: `get_current_datetime`, `set_reminder`, `run_shell_command`, `remember`, `recall`, `forget`, `switch_model`, `learn_skill`, `browser_navigate`, `browser_snapshot`, `browser_click`, `browser_fill`, `browser_screenshot`, `browser_eval`, `browser_text`, `browser_close` — plus any MCP tools.

## mcp-servers.json (per-agent)

Add MCP servers scoped to this agent only. Same format as the global `billionbot/mcp-servers.json`:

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

Per-agent servers are merged with global servers when the agent is active.

## Switching agents from Telegram

| Command | Effect |
|---------|--------|
| `/agent` | Opens inline keyboard listing all agents. Tap to switch. ✅ marks current. |
| `/agent <name>` | Switch directly, e.g. `/agent billionbot` |
| `/agent default` | Deselect and return to built-in Copilot agent |

Agent switching takes effect immediately on the next message. The active agent persists until you switch again or run `/reset`.

## Default agent

Add to `.env`:

```
DEFAULT_AGENT=billionbot
```

This agent is automatically selected on every startup and after every `/reset`.

## Creating an agent

1. Create a directory under `billionbot/agents/`:
   ```bash
   mkdir billionbot/agents/my-agent
   ```

2. Write `billionbot/agents/my-agent/AGENT.md`:
   ```markdown
   # My Agent
   > What makes this agent unique.

   You are My Agent. Your purpose is...
   ```

3. Optionally add `tools.json` and/or `mcp-servers.json`.

4. In Docker, changes to `billionbot/agents/` take effect on the next `/reset` (it's part of the live bind mount). No rebuild needed.

5. Use `/agent` in Telegram to verify it appears and switch to it.

## Bundled agents

| Agent | Description |
|-------|-------------|
| `billionbot` | Personal AI assistant — direct, efficient, no filler |

## Notes

- Agent names are case-sensitive and must match the directory name exactly
- The session is not reset when switching agents — conversation history carries over
- If `DEFAULT_AGENT` references a name that doesn't exist, a warning is logged and the built-in agent is used
