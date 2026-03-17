# Contributing

Guide for developers working on billionbot.

## Prerequisites

- Node.js ≥ 20
- `gh` CLI installed and authenticated (`gh auth login`) — or set `GH_TOKEN`
- A Telegram bot token and your user ID (see README setup)

## Local development setup

```bash
# 1. Install dependencies (also downloads Playwright Chromium)
npm install

# 2. Configure environment
cp .env.example .env
# Fill in TELEGRAM_BOT_TOKEN, TELEGRAM_ALLOWED_USER_ID

# 3. Start in dev mode (ts-node with watch)
npm run dev
```

Dev mode runs TypeScript directly without compiling. The bot restarts automatically on file changes.

## Project structure

```
bds-copilot-claw/
  src/
    index.ts              ← entry point: starts CopilotManager + Telegram bot
    config.ts             ← env var loading, Config interface
    session-store.ts      ← persists Copilot session ID to SQLite
    copilot/
      manager.ts          ← CopilotManager: SDK lifecycle, routing, tools
      router.ts           ← auto model routing: resolveModel(), tier logic
      classifier.ts       ← LLM classifier session for tier classification
      agents.ts           ← loads agents from billionbot/agents/ directory
      permissions.ts      ← Telegram inline keyboard permission handler
    telegram/
      handlers.ts         ← bot command handlers (/reset, /agent, /memory, etc.)
      streaming.ts        ← streaming response → Telegram chunking
      markdown.ts         ← MarkdownV2 escaping and formatting
    tools/
      index.ts            ← all custom tool definitions
    store/
      db.ts               ← SQLite: session state, memories, conversation log, token usage
  billionbot/
    agents/               ← agent persona directories (git-tracked)
    skills/               ← bundled skill directories (git-tracked)
    mcp-servers.json      ← MCP server config (git-tracked)
    workspace/            ← AI/user working files (gitignored)
    db.sqlite             ← runtime database (gitignored)
  docs/                   ← this documentation
  Dockerfile
  docker-compose.yml
  .env.example
```

## Build

```bash
npm run build   # tsc → dist/
npm start       # run dist/index.js
```

TypeScript is compiled to `dist/` — no source maps in production. The `postinstall` script downloads Playwright's Chromium binary automatically after `npm install`.

## Adding a tool

1. Open `src/tools/index.ts`
2. Add a new `defineTool()` call following the existing pattern:
   ```ts
   const myTool = defineTool("my_tool", {
     description: "What this tool does and when to use it.",
     parameters: {
       type: "object",
       properties: {
         input: { type: "string", description: "..." },
       },
       required: ["input"],
     },
     handler: async (params) => {
       const { input } = params as { input: string };
       // do work
       return "result string";
     },
   });
   ```
3. Add it to the `createTools()` return array at the bottom of the file
4. The tool is automatically registered with the Copilot session on next start

Tool handlers must return a `string`. The AI sees this string as the tool result.

## Adding a bundled skill

1. Create a directory under `billionbot/skills/`:
   ```bash
   mkdir billionbot/skills/my-skill
   ```
2. Create `billionbot/skills/my-skill/SKILL.md` with YAML frontmatter:
   ```markdown
   ---
   name: my-skill
   version: 1.0.0
   description: |
     What this skill does. Write trigger phrases here so the AI
     knows when to apply it.
   ---

   Instructions for the AI...
   ```
3. Restart the bot (`npm run dev`) or use `/reset` in Telegram

See [skills.md](./skills.md) for the full format reference.

## Adding an agent

1. Create `billionbot/agents/my-agent/AGENT.md` (see [agents.md](./agents.md) for format)
2. Optionally add `tools.json` and `mcp-servers.json`
3. Restart or use `/reset` — agents are loaded at session creation

## Key design decisions

### Message queue
Concurrent Telegram messages are serialised through a FIFO queue in `CopilotManager`. This prevents race conditions and duplicate responses.

### Streaming via events
The SDK's streaming events (`assistant.message_delta`) are used rather than `sendAndWait`. Tokens are accumulated and chunked to Telegram in real time, staying under the 4096-character limit.

### Separate classifier session
The LLM classifier uses a dedicated `CopilotSession` with `streaming: false`. This keeps classification fast and doesn't pollute the main conversation context.

### Config singleton
`loadConfig()` is called once and cached. `updateModel()` mutates the cached config. This avoids re-reading env vars on every request.

### SQLite for everything persistent
Session ID, memories, conversation log, token usage, router config, and arbitrary key-value state all go into `billionbot/db.sqlite`. WAL mode is enabled for concurrent read performance.

## TypeScript notes

- Strict mode is not enabled — contributions should avoid `any` where possible but it's not enforced
- ESM modules (`"type": "module"` in package.json) — imports need `.js` extensions
- The SDK types are in `@github/copilot-sdk` — check `node_modules/@github/copilot-sdk/dist/*.d.ts` for the full type surface
