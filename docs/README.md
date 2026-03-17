# billionbot — Documentation

A personal AI assistant powered by the [GitHub Copilot SDK](https://github.com/github/copilot-sdk), accessible via Telegram.

## Docs index

| Document | What it covers |
|----------|---------------|
| [setup.md](./setup.md) | Native setup, dev mode, pm2 daemon, upgrades |
| [skills.md](./skills.md) | All 19 bundled skills + how to create your own |
| [agents.md](./agents.md) | Named personas, AGENT.md format, per-agent MCP and tool config |
| [router.md](./router.md) | Auto model routing — tiers, classifier, override rules, env vars |
| [tools.md](./tools.md) | All built-in tools reference |
| [memory.md](./memory.md) | Long-term memory system — categories, storage, commands |
| [mcp.md](./mcp.md) | MCP server configuration (global + per-agent) |
| [workspace.md](./workspace.md) | The `billionbot/workspace/` directory — AI-generated files, shell cwd |
| [docker.md](./docker.md) | Full Docker setup guide with troubleshooting |
| [sdk.md](./sdk.md) | How the Copilot SDK is used internally |
| [contributing.md](./contributing.md) | Dev setup, project structure, extending the bot |
| [troubleshooting.md](./troubleshooting.md) | Common issues and fixes |

---

## Bot commands quick-reference

| Command | What it does |
|---------|-------------|
| _(any message)_ | Chat with the AI |
| `/help` | Show command list |
| `/reset` | Fresh conversation — clears history, reapplies default agent |
| `/cancel` | Abort in-progress request |
| `/agent` | List agents + switch via inline keyboard |
| `/agent <name>` | Switch directly, e.g. `/agent billionbot` |
| `/agent default` | Return to built-in Copilot agent |
| `/skills` | List all loaded skills |
| `/skills <name>` | Show a specific skill's description and source |
| `/usage` | Token usage, message stats, memory count, model routing |
| `/memory` | View everything the bot has remembered about you |
| `/tools` | List available tools |
| `/mcp` | List configured MCP servers |
| `/model <name>` | Manually pin a model for the session |

---

## How a message flows

```
Telegram message
  → message queue (serialised, no duplicates)
    → auto-router classifies tier (fast / standard / premium)
      → memory injected into prompt
        → Copilot SDK session.send()
          → tools executed as needed (with permission approval)
            → streaming response chunked back to Telegram
              → conversation logged to SQLite
```
