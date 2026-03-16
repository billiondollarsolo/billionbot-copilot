# GitHub Copilot SDK — Technical Deep-Dive

**Repository:** [github/copilot-sdk](https://github.com/github/copilot-sdk)
**Research date:** 2026-03-16 | **Latest commit:** `485ea5ed` | **Latest release:** v0.1.32

---

## Executive Summary

The GitHub Copilot SDK (`github/copilot-sdk`) is a **multi-language, MIT-licensed SDK** (TypeScript, Python, Go, .NET) that exposes the GitHub Copilot CLI's agentic runtime — the same engine behind Copilot CLI — as a programmable API. Applications communicate with the CLI via **JSON-RPC over stdio**, gaining access to the full Copilot agent loop (planning, tool invocation, file editing) without building their own orchestration layer. Released in January 2026 and currently in **Technical Preview** (v0.1.32), the repo has accumulated 7,857 GitHub stars and 985 forks in under two months, indicating strong developer interest. The SDK supports BYOK (Bring Your Own Key) to bypass GitHub auth entirely via OpenAI, Azure, Anthropic, or any OpenAI-compatible endpoint.

---

## Architecture Overview

All four SDK implementations share the same conceptual architecture:

```
┌──────────────────────────────────────────────────────────────┐
│                     Your Application                         │
│                                                              │
│   ┌─────────────┐     ┌────────────────────────────────┐    │
│   │ CopilotClient│────▶│  CopilotSession                │    │
│   │             │     │  - send() / sendAndWait()       │    │
│   │ - start()   │     │  - on(event, handler)          │    │
│   │ - stop()    │     │  - defineTool / onPermission   │    │
│   │ - listModels│     │  - MCP servers                 │    │
│   └─────────────┘     └────────────────────────────────┘    │
│         │                          │                          │
│   JSON-RPC (stdio pipe or TCP)     │                          │
│         │                          │                          │
└─────────┼──────────────────────────┼──────────────────────────┘
          ▼                          ▼
   ┌─────────────────────────────────────────┐
   │        Copilot CLI (server mode)        │
   │   copilot-agent-runtime                 │
   │   - Protocol version negotiation        │
   │   - LLM API calls (GitHub / BYOK)       │
   │   - Built-in tools (grep, edit, etc.)  │
   │   - MCP server subprocess management   │
   └─────────────────────────────────────────┘
              │                    │
   ┌──────────▼──────┐   ┌────────▼─────────┐
   │   GitHub API /  │   │  BYOK Provider   │
   │   Copilot LLM   │   │  (OpenAI/Azure/  │
   │   endpoint      │   │  Anthropic/Ollama│
   └─────────────────┘   └──────────────────┘
```

The SDK spawns the Copilot CLI as a **subprocess** (or connects to an already-running external server), then establishes a bidirectional JSON-RPC channel over the process's stdin/stdout. The CLI process manages all LLM communication; the SDK's job is transport, session lifecycle, and surfacing rich typed events to application code.[^1]

### Protocol Version

All four SDKs embed a **generated constant** for the current protocol version:

| Language | File | Constant |
|----------|------|----------|
| TypeScript | `nodejs/src/sdkProtocolVersion.ts` | `SDK_PROTOCOL_VERSION = 3` |
| Python | `python/copilot/sdk_protocol_version.py` | `SDK_PROTOCOL_VERSION = 3` |
| Go | `go/sdk_protocol_version.go` | `SdkProtocolVersion = 3` |
| .NET | `dotnet/src/SdkProtocolVersion.cs` | `Version = 3` |

This constant is auto-generated from `sdk-protocol-version.json` at the repository root[^2] and **must match** the version expected by the `copilot-agent-runtime` server. Protocol v3 (the current version) introduced multi-client event broadcasting; v2 targeted individual clients. As of v0.1.32 the SDK maintains backward compatibility with v2 servers via automatic adaptation.[^3]

---

## Repository Structure

```
github/copilot-sdk/
├── nodejs/               # TypeScript / Node.js SDK
│   └── src/
│       ├── client.ts     # CopilotClient — process lifecycle + auth
│       ├── session.ts    # CopilotSession — message dispatch + events
│       ├── types.ts      # Full type surface exported to consumers
│       ├── index.ts      # Public entry point / re-exports
│       ├── telemetry.ts  # OpenTelemetry trace context support
│       └── generated/    # Codegen'd JSON-RPC event types
│
├── python/copilot/       # Python SDK
│   ├── client.py         # CopilotClient
│   ├── session.py        # CopilotSession
│   ├── jsonrpc.py        # Low-level JSON-RPC transport
│   ├── tools.py          # define_tool() helper
│   ├── types.py          # Pydantic type models
│   ├── telemetry.py      # OTel support
│   └── generated/        # Codegen'd types
│
├── go/                   # Go SDK
│   ├── client.go         # NewClient / Start / Stop
│   ├── session.go        # CreateSession / SendAndWait
│   ├── definetool.go     # DefineTool[T any, U any] generic helper
│   ├── types.go          # All exported types
│   ├── permissions.go    # PermissionRequestResultKind constants
│   ├── generated_session_events.go  # Codegen'd event types (61 KB)
│   └── rpc/              # JSON-RPC layer
│
├── dotnet/src/           # .NET / C# SDK
│   ├── Client.cs         # CopilotClient (IAsyncDisposable)
│   ├── Session.cs        # CopilotSession (IAsyncDisposable)
│   ├── Types.cs          # All C# types (70 KB)
│   ├── PermissionHandlers.cs  # PermissionHandler.ApproveAll
│   └── Generated/        # Codegen'd types
│
├── docs/                 # Cross-SDK documentation
│   ├── getting-started.md
│   ├── auth/             # Auth methods + BYOK
│   ├── features/         # Hooks, agents, MCP, skills, streaming, etc.
│   ├── setup/            # Deployment, scaling
│   └── observability/    # OpenTelemetry
│
├── scripts/codegen/      # Type generation scripts
├── sdk-protocol-version.json   # {"version": 3}
└── justfile              # Cross-language build/test commands
```

---

## TypeScript / Node.js SDK

**Package:** `@github/copilot-sdk` (npm)  
**Install:** `npm install @github/copilot-sdk`  
**Node.js requirement:** ≥ 20.0.0

### Key files

| File | Size | Purpose |
|------|------|---------|
| `nodejs/src/client.ts` | 60 KB | `CopilotClient` — spawns CLI, manages connection |
| `nodejs/src/session.ts` | 28 KB | `CopilotSession` — prompt dispatch, events |
| `nodejs/src/types.ts` | 31 KB | Full exported type surface |
| `nodejs/src/index.ts` | ~1.6 KB | Public exports |

### Public API surface[^4]

```typescript
import { CopilotClient, CopilotSession, defineTool, approveAll } from "@github/copilot-sdk";
import type {
  SessionConfig, ResumeSessionConfig, MessageOptions, SessionEvent,
  SessionEventType, PermissionHandler, PermissionRequest, PermissionRequestResult,
  Tool, ToolHandler, ToolInvocation, ToolResult,
  ModelInfo, MCPServerConfig, MCPLocalServerConfig, MCPRemoteServerConfig,
  CustomAgentConfig, TelemetryConfig, TraceContext, TraceContextProvider,
  // ... 30+ more types
} from "@github/copilot-sdk";
```

### Core workflow

```typescript
import { CopilotClient, defineTool, approveAll } from "@github/copilot-sdk";

const client = new CopilotClient();

// Register custom tool
const weatherTool = defineTool("get_weather", {
  description: "Get current weather",
  parameters: { city: { type: "string" } },
  handler: async (params) => `Weather in ${params.city}: 22°C`,
});

// Create session
const session = await client.createSession({
  model: "gpt-5.2-codex",
  tools: [weatherTool],
  onPermissionRequest: approveAll,
});

// Send and wait for completion
const result = await session.sendAndWait({ prompt: "What's the weather in London?" });
console.log(result?.data?.content);

await session.disconnect();
await client.stop();
```

### Runtime dependencies[^5]

| Package | Version | Purpose |
|---------|---------|---------|
| `vscode-jsonrpc` | ^8.2.1 | JSON-RPC transport (VS Code protocol) |
| `zod` | ^4.3.6 | Runtime schema validation for tool params |
| `@github/copilot` | ^1.0.4 | The CLI binary itself |

---

## Python SDK

**Package:** `github-copilot-sdk` (PyPI)  
**Install:** `pip install github-copilot-sdk`  
**Python requirement:** ≥ 3.11

### Key files

| File | Size | Purpose |
|------|------|---------|
| `python/copilot/client.py` | 64 KB | `CopilotClient` — async, subprocess management |
| `python/copilot/session.py` | 30 KB | `CopilotSession` — async event loop |
| `python/copilot/jsonrpc.py` | 14 KB | Low-level JSON-RPC transport |
| `python/copilot/tools.py` | 7 KB | `define_tool()` decorator |
| `python/copilot/types.py` | 38 KB | Pydantic v2 models for all types |

### Runtime dependencies[^6]

| Package | Purpose |
|---------|---------|
| `pydantic>=2.0` | Typed model validation |
| `python-dateutil>=2.9.0` | Datetime parsing |
| `opentelemetry-api>=1.0.0` | Optional: telemetry (install via `pip install github-copilot-sdk[telemetry]`) |

### Public API surface[^7]

```python
from copilot import (
    CopilotClient, CopilotSession, define_tool,
    SessionConfig, ResumeSessionConfig, PermissionRequest, PermissionRequestResult,
    Tool, ToolHandler, ToolInvocation, ToolResult,
    ModelInfo, MCPLocalServerConfig, MCPRemoteServerConfig,
    CustomAgentConfig, TelemetryConfig, ProviderConfig,
    AzureProviderOptions, ConnectionState, StopError,
    # ... 30+ more types
)
```

### Core workflow (async)

```python
import asyncio
from copilot import CopilotClient, define_tool

@define_tool("get_weather", description="Get current weather")
async def weather(city: str) -> str:
    return f"Weather in {city}: 22°C"

async def main():
    client = CopilotClient()
    await client.start()

    session = await client.create_session({
        "model": "gpt-5.2-codex",
        "tools": [weather],
        "on_permission_request": lambda req, inv: {"kind": "approved"},
    })

    response = await session.send_and_wait({"prompt": "Weather in London?"})
    print(response.data.content)

    await session.disconnect()
    await client.stop()

asyncio.run(main())
```

---

## Go SDK

**Module:** `github.com/github/copilot-sdk/go`  
**Install:** `go get github.com/github/copilot-sdk/go`  
**Go requirement:** ≥ 1.24

### Key files

| File | Size | Purpose |
|------|------|---------|
| `go/client.go` | 48 KB | `Client` struct, `NewClient()`, `Start()`, `Stop()` |
| `go/session.go` | 25 KB | `Session`, `CreateSession()`, `SendAndWait()` |
| `go/definetool.go` | 4 KB | Generic `DefineTool[T, U any]()` with auto JSON schema |
| `go/types.go` | 38 KB | All exported types |
| `go/generated_session_events.go` | 61 KB | Generated event types |
| `go/permissions.go` | 0.4 KB | `PermissionKind*` constants |

### DefineTool generic helper[^8]

The Go SDK uses generics (Go 1.18+) to provide type-safe tool registration with **automatic JSON schema generation** via `github.com/google/jsonschema-go`:

```go
type GetWeatherParams struct {
    City string `json:"city" jsonschema:"city name"`
    Unit string `json:"unit" jsonschema:"temperature unit"`
}

tool := copilot.DefineTool("get_weather", "Get current weather",
    func(params GetWeatherParams, inv copilot.ToolInvocation) (any, error) {
        return fmt.Sprintf("Weather in %s: 22°%s", params.City, params.Unit), nil
    })
```

The schema generation panics at startup if the type is invalid — a deliberate programming-time failure rather than a runtime failure in production.[^8]

### Runtime dependencies[^9]

| Package | Purpose |
|---------|---------|
| `github.com/google/jsonschema-go` v0.4.2 | JSON Schema generation from Go types |
| `github.com/klauspost/compress` v1.18.3 | Message compression |
| `github.com/google/uuid` v1.6.0 | Session ID generation |
| `go.opentelemetry.io/otel` v1.35.0 | OpenTelemetry trace propagation |

### Core workflow

```go
ctx := context.Background()
client := copilot.NewClient(nil)
if err := client.Start(ctx); err != nil {
    log.Fatal(err)
}
defer client.Stop()

session, err := client.CreateSession(ctx, &copilot.SessionConfig{
    Model:               "gpt-5.2-codex",
    Tools:               []copilot.Tool{weatherTool},
    OnPermissionRequest: copilot.ApproveAllPermissions,
})

response, err := session.SendAndWait(ctx, copilot.MessageOptions{
    Prompt: "What's the weather in London?",
})
fmt.Println(*response.Data.Content)
```

---

## .NET / C# SDK

**Package:** `GitHub.Copilot.SDK` (NuGet)  
**Install:** `dotnet add package GitHub.Copilot.SDK`

### Key files

| File | Size | Purpose |
|------|------|---------|
| `dotnet/src/Client.cs` | 70 KB | `CopilotClient` (IAsyncDisposable) |
| `dotnet/src/Session.cs` | 36 KB | `CopilotSession` (IAsyncDisposable) |
| `dotnet/src/Types.cs` | 70 KB | All C# record/class types |
| `dotnet/src/PermissionHandlers.cs` | 0.7 KB | `PermissionHandler.ApproveAll` |
| `dotnet/src/Generated/` | dir | Codegen'd event types |

### AOT / NativeAOT support

The .NET SDK is explicitly AOT-compatible. It uses **StreamJsonRpc** (from Visual Studio's JSON-RPC library) with source-generated `System.Text.Json` contexts. A known issue fixed in v0.1.30+: when a `CancellationToken` fires, `StreamJsonRpc` internally attempts to serialize its own `RequestId` type; the SDK adds a reflection-based fallback `IJsonTypeInfoResolver` for StreamJsonRpc-internal types only, ensuring AOT compatibility for SDK types while handling the edge case.[^10]

### Core workflow

```csharp
using GitHub.Copilot.SDK;

await using var client = new CopilotClient();
await using var session = await client.CreateSessionAsync(new SessionConfig
{
    Model = "gpt-5.2-codex",
    Tools = [AIFunctionFactory.Create(GetWeather, "get_weather")],
    OnPermissionRequest = PermissionHandler.ApproveAll,
});

var response = await session.SendAndWaitAsync(new MessageOptions
{
    Prompt = "What's the weather in London?",
});
Console.WriteLine(response?.Data.Content);
```

The .NET SDK uses `Microsoft.Extensions.AI`'s `AIFunctionFactory.Create()` for tool definition, integrating with the existing .NET AI ecosystem.[^11]

---

## Authentication System

The SDK resolves credentials in a fixed priority chain[^12]:

| Priority | Source | How to Trigger |
|----------|--------|----------------|
| 1 | Explicit `githubToken` | Pass `githubToken` to constructor |
| 2 | HMAC key | `CAPI_HMAC_KEY` or `COPILOT_HMAC_KEY` env vars |
| 3 | Direct API token | `GITHUB_COPILOT_API_TOKEN` + `COPILOT_API_URL` env vars |
| 4 | `COPILOT_GITHUB_TOKEN` | Environment variable |
| 5 | `GH_TOKEN` | GitHub CLI compatible |
| 6 | `GITHUB_TOKEN` | GitHub Actions compatible |
| 7 | Stored OAuth credentials | From prior `copilot` CLI login (interactive) |
| 8 | GitHub CLI | `gh auth` credentials |

**Supported token types for OAuth GitHub App flow:** `gho_` (OAuth), `ghu_` (GitHub App user access), `github_pat_` (fine-grained PAT). Classic PATs (`ghp_`) are **not** supported.[^12]

### BYOK (Bring Your Own Key)

BYOK completely bypasses GitHub auth. Supported providers[^13]:

| Provider | `type` value | Notes |
|----------|-------------|-------|
| OpenAI | `"openai"` | Direct OpenAI API |
| Azure OpenAI (native) | `"azure"` | `*.openai.azure.com` host-only URL |
| Azure AI Foundry | `"openai"` | Full `/openai/v1/` path URL |
| Anthropic | `"anthropic"` | Claude models |
| Ollama | `"openai"` | No API key needed; local only |
| Microsoft Foundry Local | `"openai"` | Dynamic port; use `foundry service status` |
| vLLM / LiteLLM / other | `"openai"` | Any OpenAI-compatible endpoint |

**BYOK limitations:** No Entra ID / Azure Managed Identity support — only static API keys or bearer tokens. Entra tokens are short-lived (~1 hour) and the SDK has no token-refresh callback mechanism.[^13]

**Wire API format** (`wireApi`):
- `"completions"` (default) — `POST /chat/completions`
- `"responses"` — Newer Responses API, required for GPT-5 series

---

## Feature Reference

### Custom Tools

All four SDKs provide a `defineTool` / `DefineTool` helper that generates a JSON Schema from the handler's parameter type:

| Language | Function | Schema Source |
|----------|----------|---------------|
| TypeScript | `defineTool(name, { handler, parameters })` | Manual JSON Schema object or Zod |
| Python | `define_tool(name, description)` decorator | Python type annotations via Pydantic |
| Go | `DefineTool[T, U any](name, desc, handler)` | `github.com/google/jsonschema-go` reflection |
| .NET | `AIFunctionFactory.Create(func, name)` | `System.ComponentModel.Description` attributes |

Built-in tool override is supported (v0.1.30+): register a tool with the same name as a built-in (e.g., `grep`, `edit_file`) plus `overridesBuiltInTool: true`.[^14]

### MCP Server Integration

Sessions can connect to **Model Context Protocol** servers for external tool access[^15]:

- **Local/stdio**: Subprocess launched by CLI runtime, communicates via stdin/stdout
- **Remote/HTTP**: HTTP or SSE endpoint

Tool filtering is configurable per server (`tools: ["*"]` = all, `[]` = none, or a list of specific tool names).

### Skills

Skills are reusable prompt modules — named directories containing a `SKILL.md` file with optional YAML frontmatter[^16]:

```
skills/
├── code-review/
│   └── SKILL.md    # ---\nname: code-review\n---\n# Instructions...
└── documentation/
    └── SKILL.md
```

Skills are loaded via `skillDirectories` on `SessionConfig` and inject their content into the session's system context.

### Session Persistence & Resumption

Sessions can be persisted by storing the `session.sessionId` and resumed later with `client.resumeSession(id, config)`. Protocol v3 multi-client support allows different clients to reconnect to the same session and contribute different tools — if one client approves a permission request, all connected clients see the result.[^3]

### Streaming Events

Sessions emit 40+ typed event types when `streaming: true`[^17]:

| Event category | Examples |
|---------------|---------|
| LLM output | `assistant.message`, `assistant.message.delta` |
| Tool lifecycle | `tool.invocation.started`, `tool.invocation.finished` |
| Permissions | `permission.requested`, `permission.completed` |
| Session state | `session.idle`, `session.thinking` |
| Errors | `session.error`, `tool.error` |

### Hooks

Hooks intercept the agent loop at specific lifecycle points, allowing applications to:
- Inspect or modify tool inputs/outputs before/after execution
- Cancel or redirect tool calls
- Handle errors or retry logic

### OpenTelemetry Integration (v0.1.31+)

All four SDKs support W3C Trace Context propagation (`traceparent`/`tracestate`) on:
- `session.create`
- `session.resume`
- `session.send` RPC calls

Plus trace context restoration in tool call handlers so user code executes within the correct distributed trace span.[^18]

`TelemetryConfig` maps to CLI environment variables for OTLP endpoint, file exporter path, source name, and capture-content toggle.

### Steering & Queueing

Two message delivery modes are available:
- **Steering**: Immediate mid-turn injection — redirects the agent while it's thinking
- **Queueing**: Appended to a FIFO queue processed in order after the current turn completes

### Custom Agents

Custom agents are named sub-agents with scoped tool sets and system instructions. They can be invoked by name to handle specialized subtasks within a parent session.

---

## Code Generation Pipeline

All four SDKs share generated type files, produced by scripts in `scripts/codegen/`:

- `nodejs/src/generated/` — TypeScript types from JSON Schema
- `python/copilot/generated/` — Python Pydantic models
- `go/generated_session_events.go` — Go structs (61 KB)
- `dotnet/src/Generated/` — C# record types

The protocol version constant across all four SDKs is also generated (from `sdk-protocol-version.json`) via `scripts/update-protocol-version.ts`. The `justfile` at the repo root provides a unified cross-language build/test/codegen system.[^19]

---

## Multi-Client Architecture (Protocol v3)

Protocol v3 introduced event broadcasting — a significant architectural shift[^3]:

```
                 ┌─────────────┐
                 │  Client 1   │ (has "search" tool)
                 └──────┬──────┘
                        │ resumes same session
                 ┌──────▼──────┐
                 │  CLI Server │ ──broadcasts──▶ external_tool.requested
                 └──────┬──────┘                permission.requested
                        │
                 ┌──────▼──────┐
                 │  Client 2   │ (has "analyze" tool)
                 └─────────────┘
```

In v2, tool calls were routed to a specific client. In v3, ALL connected clients see `external_tool.requested` and `permission.requested` events, so:
- Multiple clients can contribute **complementary tool sets** to a single session
- Permission approval by **any one client** resolves the request for all observers
- No code changes needed for existing v3 applications — the SDK auto-adapts when connecting to a v2 server

---

## Community SDKs

Unofficial community-maintained implementations also exist[^20]:

| Language | Repository |
|----------|-----------|
| Java | [copilot-community-sdk/copilot-sdk-java](https://github.com/copilot-community-sdk/copilot-sdk-java) |
| Rust | [copilot-community-sdk/copilot-sdk-rust](https://github.com/copilot-community-sdk/copilot-sdk-rust) |
| Clojure | [copilot-community-sdk/copilot-sdk-clojure](https://github.com/copilot-community-sdk/copilot-sdk-clojure) |
| C++ | [0xeb/copilot-sdk-cpp](https://github.com/0xeb/copilot-sdk-cpp) |

---

## Key Repositories Summary

| Repository | Purpose | Key Files |
|-----------|---------|-----------|
| [github/copilot-sdk](https://github.com/github/copilot-sdk) | Official multi-language SDK | `nodejs/`, `python/`, `go/`, `dotnet/` |
| [github/awesome-copilot](https://github.com/github/awesome-copilot) | Cookbook recipes & instructions | `cookbook/copilot-sdk/`, `instructions/` |
| [github/github-mcp-server](https://github.com/github/github-mcp-server) | Official GitHub MCP server (usable with SDK) | — |
| [modelcontextprotocol/servers](https://github.com/modelcontextprotocol/servers) | Community MCP servers | Many |
| [copilot-community-sdk/*](https://github.com/copilot-community-sdk) | Community language bindings | Java, Rust, Clojure |

---

## Recent Development History (March 2026)

Based on the top 10 commits as of March 16, 2026:

| Commit | Feature | Author |
|--------|---------|--------|
| `485ea5e` | Remove outdated pre-TelemetryConfig OTel docs | Stephen Toub (Microsoft) |
| `1dba08d` | Python: add typed overloads for `CopilotClient.on()` | Brett Cannon |
| `c9160ba` | Python: update `send()` / `send_and_wait()` signatures | Brett Cannon |
| `ea90f07` | Add `reasoningEffort` to `setModel` across all SDKs | Patrick Nikoletich |
| `a29dc18` | .NET: fix `CancellationToken`/StreamJsonRpc AOT crash | Shane Neuville |
| `f2d21a0` | OpenTelemetry support across all 4 SDKs | Stephen Toub |

Notable contributors: **Stephen Toub** (Microsoft, .NET runtime team), **Brett Cannon** (Python core developer), **Steve Sanderson** (Blazor creator), **Shane Neuville** (MAUI team). The team spans GitHub and Microsoft.

---

## Confidence Assessment

| Claim | Confidence | Source |
|-------|-----------|--------|
| Architecture (JSON-RPC + subprocess) | High | README, source files across all 4 SDKs |
| Protocol version = 3 | High | 4 identical generated constants, `sdk-protocol-version.json` |
| Public API surface | High | `index.ts`, `__init__.py`, `go/client.go` header |
| Authentication priority order | High | `docs/auth/index.md` |
| BYOK providers and limitations | High | `docs/auth/byok.md` |
| Feature list (MCP, skills, hooks, etc.) | High | `docs/features/` directory |
| v0.1.32 as latest release | High | `CHANGELOG.md` |
| Repo stats (stars, forks) | High | GitHub search results |
| .NET AOT crash fix details | High | Commit `a29dc18` message with deep technical detail |
| NuGet/npm version numbers | Medium | package.json shows 0.1.8; CHANGELOG shows 0.1.32 (separate version tracking) |

---

## Footnotes

[^1]: [`README.md`](https://github.com/github/copilot-sdk/blob/485ea5ed/README.md) — Architecture section: "All SDKs communicate with the Copilot CLI server via JSON-RPC"

[^2]: [`sdk-protocol-version.json`](https://github.com/github/copilot-sdk/blob/485ea5ed/sdk-protocol-version.json) — `{"version": 3}`

[^3]: [`CHANGELOG.md` v0.1.31](https://github.com/github/copilot-sdk/blob/485ea5ed/CHANGELOG.md#v0131) — "Feature: multi-client tool and permission broadcasts (protocol v3)"; v0.1.32 backward-compat note

[^4]: [`nodejs/src/index.ts`](https://github.com/github/copilot-sdk/blob/485ea5ed/nodejs/src/index.ts) — Full export list

[^5]: [`nodejs/package.json`](https://github.com/github/copilot-sdk/blob/485ea5ed/nodejs/package.json) — `dependencies` block

[^6]: [`python/pyproject.toml`](https://github.com/github/copilot-sdk/blob/485ea5ed/python/pyproject.toml) — `dependencies` and `[project.optional-dependencies]`

[^7]: [`python/copilot/__init__.py`](https://github.com/github/copilot-sdk/blob/485ea5ed/python/copilot/__init__.py) — `__all__` list

[^8]: [`go/definetool.go`](https://github.com/github/copilot-sdk/blob/485ea5ed/go/definetool.go) — `DefineTool[T any, U any]` implementation with JSON schema generation

[^9]: [`go/go.mod`](https://github.com/github/copilot-sdk/blob/485ea5ed/go/go.mod) — `require` block

[^10]: Commit [`a29dc18`](https://github.com/github/copilot-sdk/commit/a29dc1877f6947b95f13b127e9d2d5ab60249896) — "fix(dotnet): add fallback TypeInfoResolver for StreamJsonRpc.RequestId"

[^11]: [`dotnet/src/PermissionHandlers.cs`](https://github.com/github/copilot-sdk/blob/485ea5ed/dotnet/src/PermissionHandlers.cs) — `PermissionHandler.ApproveAll`

[^12]: [`docs/auth/index.md`](https://github.com/github/copilot-sdk/blob/485ea5ed/docs/auth/index.md) — "Authentication Priority" section

[^13]: [`docs/auth/byok.md`](https://github.com/github/copilot-sdk/blob/485ea5ed/docs/auth/byok.md) — "Supported Providers" and "Limitations" sections

[^14]: [`CHANGELOG.md` v0.1.30](https://github.com/github/copilot-sdk/blob/485ea5ed/CHANGELOG.md) — "Feature: support overriding built-in tools" with `overridesBuiltInTool: true`

[^15]: [`docs/features/mcp.md`](https://github.com/github/copilot-sdk/blob/485ea5ed/docs/features/mcp.md) — Full MCP configuration reference

[^16]: [`docs/features/skills.md`](https://github.com/github/copilot-sdk/blob/485ea5ed/docs/features/skills.md) — Skills directory structure and SKILL.md format

[^17]: [`docs/features/streaming-events.md`](https://github.com/github/copilot-sdk/blob/485ea5ed/docs/features/streaming-events.md) — Event type reference

[^18]: Commit [`f2d21a0`](https://github.com/github/copilot-sdk/commit/f2d21a0b4aaf04745f347d8e194600bb5bc115c5) — "feat: add OpenTelemetry support across all SDKs"

[^19]: [`justfile`](https://github.com/github/copilot-sdk/blob/485ea5ed/justfile) — Cross-language build system

[^20]: [`README.md` — "Unofficial, Community-maintained SDKs"](https://github.com/github/copilot-sdk/blob/485ea5ed/README.md#unofficial-community-maintained-sdks)
