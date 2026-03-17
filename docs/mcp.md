# MCP Servers

billionbot supports the Model Context Protocol (MCP), letting you connect external tools and data sources to the AI. MCP servers can be global (available to all agents) or scoped to a specific agent.

## Global MCP servers

Edit `billionbot/mcp-servers.json`. All agents have access to these tools.

```json
[
  {
    "name": "my-server",
    "type": "local",
    "command": "node",
    "args": ["/absolute/path/to/server.js"],
    "tools": ["tool1", "tool2"]
  }
]
```

In Docker, `billionbot/mcp-servers.json` is part of the single `./billionbot` bind mount. Changes take effect on the next `/reset` or container restart — no rebuild needed.

## Per-agent MCP servers

Create `billionbot/agents/<name>/mcp-servers.json` with the same format. These servers are only loaded when that agent is active.

```
billionbot/
  agents/
    my-agent/
      AGENT.md
      mcp-servers.json   ← only active when my-agent is selected
```

Per-agent servers are merged with global servers.

## Server config fields

| Field | Required | Description |
|-------|----------|-------------|
| `name` | ✅ | Unique identifier used in logs and `/mcp` output |
| `type` | ✅ | Server type: `local` (subprocess) or `remote` (HTTP) |
| `command` | ✅ (local) | Executable to run — `node`, `python3`, `npx`, etc. |
| `args` | ✅ (local) | Array of arguments passed to the command |
| `tools` | No | Array of tool names to expose. Omit to expose all. |
| `url` | ✅ (remote) | URL for remote MCP server |

## Example: GitHub MCP server

```json
[
  {
    "name": "github",
    "type": "local",
    "command": "npx",
    "args": ["-y", "@github/github-mcp-server"],
    "tools": ["create_issue", "list_pull_requests", "search_code"]
  }
]
```

## Example: Local Python server

```json
[
  {
    "name": "my-db-tools",
    "type": "local",
    "command": "python3",
    "args": ["/billionbot/workspace/mcp/db_server.py"]
  }
]
```

## Checking loaded servers

```
/mcp
```

Lists all MCP servers currently loaded, with their names and tool counts.

## Notes

- MCP servers are started as subprocesses when the Copilot session starts
- If a server fails to start, it's skipped and logged — the bot continues without it
- Use `tools.json` in an agent directory to restrict which MCP tools that agent can access (along with built-in tools)
