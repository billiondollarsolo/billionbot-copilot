# Copilot SDK

billionbot is built on the [GitHub Copilot SDK](https://github.com/github/copilot-sdk) (`@github/copilot-sdk`). This doc explains how the SDK is used internally.

## Authentication

The SDK spawns a bundled Copilot CLI subprocess and communicates with it over stdio. Authentication happens one of two ways:

### Option A — Direct token (recommended for Docker)

If `GH_TOKEN` is set in the environment:

```ts
this.client = new CopilotClient({ githubToken: process.env.GH_TOKEN });
```

The SDK sets `COPILOT_SDK_AUTH_TOKEN` internally and passes `--auth-token-env COPILOT_SDK_AUTH_TOKEN` to the CLI subprocess. The `gh` CLI does **not** need to be authenticated.

### Option B — gh auth (local dev default)

If `GH_TOKEN` is not set:

```ts
this.client = new CopilotClient();
// useLoggedInUser: true (default)
```

The bundled CLI calls `gh auth token` to obtain a Copilot API token. Requires `gh auth login` to have been run on the host.

## Client lifecycle

```ts
// Start the CLI subprocess
await client.start();

// Create or resume a session
const session = await client.createSession(config);
// or
const session = await client.resumeSession(sessionId, config);

// Use the session...

// Stop the CLI subprocess
await client.stop();
```

## Sessions

A session represents a conversation with the AI. Sessions:
- Maintain conversation history
- Hold tool registrations
- Have a unique `sessionId` that can be persisted and resumed across restarts

billionbot persists the `sessionId` in SQLite and attempts to resume it on startup. If resume fails, a new session is created.

### Session config

```ts
const sessionConfig = {
  model: "gpt-5.4",
  tools: [...customTools],
  onPermissionRequest: permissionHandler,
  mcpServers: { "server-name": { type: "local", command: "node", args: [...] } },
  customAgents: [...agents],
  skillDirectories: ["/path/to/skills"],
  streaming: true,
};
```

## Streaming

The session sends messages and emits events as the response streams:

```ts
// Send a message (non-blocking)
session.send({ prompt: "Hello" });

// Listen for streaming tokens
session.on("assistant.message_delta", (event) => {
  const token = event.data.deltaContent;
  // append to response buffer
});

// Listen for completion
session.on("session.idle", () => {
  // response is complete
});

// Listen for errors
session.on("session.error", (event) => {
  // handle error
});

// Token usage
session.on("assistant.usage", (event) => {
  const { inputTokens, outputTokens } = event.data;
});
```

billionbot uses `session.send()` + event listeners rather than `session.sendAndWait()` to support streaming responses to Telegram.

The **classifier session** uses `session.sendAndWait()` since it needs a synchronous classification result before routing.

## Custom tools

Tools are registered at session creation time. Each tool has:
- `name` — unique identifier
- `description` — what the AI reads to decide when to call it
- `parameters` — JSON Schema for the tool's input
- `handler` — async function that executes the tool and returns a string result

```ts
{
  name: "run_shell_command",
  description: "Runs a shell command...",
  parameters: {
    type: "object",
    properties: {
      command: { type: "string" },
      cwd: { type: "string" },
    },
    required: ["command"],
  },
  handler: async (params) => {
    const { command, cwd } = params;
    // execute and return result string
  },
}
```

## Permission handler

Some tool calls require explicit approval before execution. The permission handler is called with a permission request and must return `"allow"` or `"deny"`.

billionbot's handler sends an inline keyboard to Telegram and waits for the user to tap Approve or Deny:

```
🔐 Permission Request
run_shell_command: rm -rf ./old-files

[✅ Approve]  [❌ Deny]
```

The `approveAll` helper from the SDK is used for the classifier session (classification doesn't need user approval).

## Custom agents

Custom agents (personas) are registered at session creation:

```ts
const customAgents: CustomAgentConfig[] = [
  {
    name: "billionbot",
    systemMessage: { content: "You are billionbot..." },
  },
];
```

The active agent is switched via:

```ts
await session.rpc.agent.select({ name: "billionbot" });
await session.rpc.agent.deselect();  // return to built-in
const current = await session.rpc.agent.getCurrent();
```

## Skill directories

Skills are loaded from directories and passed to the session:

```ts
skillDirectories: ["/billionbot/skills"],
```

The SDK reads `SKILL.md` files from each directory and makes them available to the model.

## Model switching

The model is set at session creation and can be updated per-message by changing the `model` property on the session send call. billionbot's router selects the model before each `session.send()` call and tracks the current model in `_currentModel`.

## Key files

| File | Role |
|------|------|
| `src/copilot/manager.ts` | `CopilotManager` class — client lifecycle, session management, routing, tool execution |
| `src/copilot/router.ts` | Auto model routing — `resolveModel()` |
| `src/copilot/classifier.ts` | LLM classifier session — `classifyWithLLM()` |
| `src/copilot/agents.ts` | Agent loading from `billionbot/agents/` directory |
| `src/copilot/permissions.ts` | Telegram inline keyboard permission handler |
