# Auto Model Router

Every message is automatically classified and routed to the best model. You never need to manually switch — the router handles it.

## How it works

```
Incoming message
  → Check override rules (keyword match)
    → if matched → use override model
  → LLM classifier (gpt-4.1 by default)
    → returns: FAST | STANDARD | PREMIUM
      → look up tier model
        → apply cooldown (don't thrash)
          → switch if warranted
```

## Tiers

| Tier | Default model | Used for |
|------|--------------|---------|
| `fast` | `gpt-4.1` | Greetings, ack, simple yes/no, casual chat |
| `standard` | `claude-sonnet-4.6` | Coding, file ops, tool use, moderate reasoning |
| `premium` | `claude-opus-4.6` | Architecture, deep analysis, complex debugging |

All three are configurable via env vars — see [Configuration](#configuration).

## The LLM classifier

Each message is sent to a fast classifier session before being processed. The classifier uses a compact system prompt and responds with exactly one word: `FAST`, `STANDARD`, or `PREMIUM`.

- Classifier model: `gpt-4.1` (configurable via `ROUTER_CLASSIFIER_MODEL`)
- Timeout: 8 seconds — if it times out, defaults to `standard`
- The classifier runs in a persistent dedicated session (not the main conversation session) so it doesn't pollute context

### Short follow-up optimisation

Messages under 20 characters that match common follow-up patterns ("yes", "ok", "go ahead", "sure", etc.) skip the LLM classifier and inherit the previous tier. This avoids a round-trip for trivial confirmations.

### Background task messages

Messages starting with `[Background task completed]` always route to `standard`.

## Override rules

Overrides bypass tier classification entirely. The message is scanned for keywords, and if matched, the override model is used regardless of tier.

| Override | Keywords | Model |
|----------|----------|-------|
| `design` | design, ui, ux, css, layout, styling, visual, mockup, wireframe, tailwind, responsive | `ROUTER_MODEL_PREMIUM` |

Overrides always win over tier classification.

## Cooldown

The router won't switch models more than once per **2 messages** (configurable via `ROUTER_COOLDOWN`). This prevents rapid thrashing when a conversation oscillates between topics.

If the cooldown is active and a switch would occur, the current model is kept for that message. The cooldown resets on every actual switch.

## Manual model override

Pin a specific model for the session:
```
/model claude-opus-4.6
```

This puts the router into manual mode — `routerMode: "manual"` — and the tier router is bypassed until the next `/reset`.

Check the current model and routing mode with `/usage`.

## Disabling the router

Set `ROUTER_ENABLED=false` in `.env` to always use `COPILOT_MODEL`. Useful if you want predictable costs or are using a model the classifier doesn't know about.

## Configuration

All router settings are configurable via environment variables:

| Variable | Default | Description |
|----------|---------|-------------|
| `ROUTER_ENABLED` | `true` | Set `false` to disable auto-routing |
| `ROUTER_MODEL_FAST` | `gpt-4.1` | Model for the fast tier |
| `ROUTER_MODEL_STANDARD` | `claude-sonnet-4.6` | Model for the standard tier |
| `ROUTER_MODEL_PREMIUM` | `claude-opus-4.6` | Model for the premium tier |
| `ROUTER_CLASSIFIER_MODEL` | `gpt-4.1` | Model used to classify each message |
| `ROUTER_COOLDOWN` | `2` | Min messages before a tier switch is allowed |
| `COPILOT_MODEL` | `gpt-5.4` | Starting model (and only model if router is disabled) |

## Available models

Models are provided by GitHub Copilot. Availability depends on your Copilot subscription. Common options:

| Model | Speed | Best for |
|-------|-------|---------|
| `gpt-4.1` | Fast | Classification, simple tasks |
| `gpt-5.4` | Fast | General use, starting model |
| `gpt-5.2-codex` | Fast | Code-heavy tasks |
| `claude-sonnet-4.6` | Standard | Coding, reasoning, tool use |
| `claude-opus-4.6` | Premium | Deep analysis, architecture |

Use `/model <name>` to try any model. The router will continue operating but the manual selection takes precedence until `/reset`.

## Implementation

- **`src/copilot/router.ts`** — `resolveModel()`, `getRouterConfig()`, override rules, cooldown logic
- **`src/copilot/classifier.ts`** — LLM classifier session, `classifyWithLLM()`
- **`src/config.ts`** — env var loading for all router settings
