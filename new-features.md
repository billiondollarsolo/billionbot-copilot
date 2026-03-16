# burkeholland/max vs bds-copilot-claw — Gap Analysis

**Research date:** 2026-03-16 | **Max commit:** `e0761c2` | **Max version:** v1.1.0

---

## Executive Summary

[`burkeholland/max`](https://github.com/burkeholland/max) is the mature reference implementation that `bds-copilot-claw` was modeled after. Both are GitHub Copilot SDK–powered Telegram bots, but Max has evolved significantly beyond the skeleton. The largest gaps fall into five categories: (1) a **long-term memory system** that makes the bot stateful across sessions, (2) a **multi-tier automatic model router** that cuts costs by using cheap models for simple messages, (3) **message lifecycle features** (cancellation, chunking, typing indicator) that prevent crashes on real-world traffic, (4) a **worker session architecture** for dispatching background coding tasks, and (5) a **daemon + HTTP API + TUI** that make Max a proper background service. `bds-copilot-claw` has things Max doesn't — a multi-agent persona system, bundled Playwright browser tools, and gstack workflow skills — but it's missing several features that will hit users immediately.

---

## Architecture Comparison

```
MAX                                          BDS-COPILOT-CLAW
───────────────────────────────────          ─────────────────────────────
Telegram ──→ Daemon ←── TUI                  Telegram ──→ Bot process
              │                                            │
         Orchestrator Session                        Single Session
              │                                            │
    ┌─────────┼─────────┐                         Custom tools
 Worker1  Worker2  WorkerN                         Skills (9)
              │                                    Agents (AGENT.md)
         SQLite DB                                 Browser tools (8)
         (memories, logs,
          worker_sessions,
          max_state)
```

Max runs as a **persistent daemon** (`max start`) with a CLI (`max tui`) that connects to it over HTTP/SSE. `bds-copilot-claw` runs as a foreground process. Max's orchestrator dispatches coding tasks to worker child sessions; ours answers directly from a single session.

---

## Feature-by-Feature Gap Table

| Feature | Max | bds-copilot-claw | Priority |
|---------|-----|-----------------|---------|
| Long-term memory (remember/recall/forget) | ✅ SQLite | ❌ | 🔴 High |
| Conversation logging (session recovery) | ✅ last 200 turns | ❌ | 🔴 High |
| Message chunking (4096 char limit) | ✅ | ❌ **BUG** | 🔴 Critical |
| Unhandled rejection guard (keeps daemon alive) | ✅ | ❌ **BUG** | 🔴 Critical |
| `infiniteSessions` SDK config | ✅ | ❌ | 🔴 High |
| Message queue (serialize concurrent messages) | ✅ | ❌ | 🟡 Medium |
| Message cancellation (`/cancel`) | ✅ | ❌ | 🟡 Medium |
| Telegram MarkdownV2 formatter | ✅ full converter | ⚠️ partial | 🟡 Medium |
| Typing indicator (`replyWithChatAction`) | ✅ repeated 4s | ⚠️ edited msg | 🟢 Low |
| Automatic model routing (3 tiers + classifier) | ✅ | ❌ | 🟡 Medium |
| Model indicator on response | ✅ `⚡ auto · model` | ❌ | 🟢 Low |
| Proactive notifications (background results) | ✅ | ❌ | 🟡 Medium |
| Worker sessions (background coding tasks) | ✅ | ❌ | 🟡 Medium |
| Session health check (30s reconnect) | ✅ | ❌ | 🟡 Medium |
| `/cancel` command | ✅ | ❌ | 🟡 Medium |
| `/restart` command + daemon restart | ✅ | ❌ | 🟢 Low |
| `/workers` command | ✅ | ❌ | 🟢 Low |
| `/memory` command | ✅ | ❌ | 🔴 High |
| Dynamic skill creation (`learn_skill` tool) | ✅ | ❌ | 🟡 Medium |
| Local skill directory (`~/.max/skills/`) | ✅ | ❌ | 🟡 Medium |
| Machine session discovery (list/attach VS Code sessions) | ✅ | ❌ | 🟢 Low |
| HTTP API (port 7777 + bearer auth) | ✅ | ❌ | 🟢 Low |
| TUI (local terminal client via SSE) | ✅ | ❌ | 🟢 Low |
| Photo sending to Telegram | ✅ | ❌ | 🟢 Low |
| Update checker (npm version) | ✅ | ❌ | 🟢 Low |
| Self-edit mode (`--self-edit` flag) | ✅ | ❌ | 🟢 Low |
| Config in `~/.max/.env` (global, not project-local) | ✅ | ❌ | 🟢 Low |
| Model validation on startup | ✅ | ❌ | 🟢 Low |
| Graceful shutdown (warns about active workers) | ✅ | ⚠️ basic | 🟢 Low |
| **Multi-agent persona system (AGENT.md)** | ❌ | ✅ | — (we're ahead) |
| **Playwright browser tools (8 native tools)** | ❌ | ✅ | — (we're ahead) |
| **Bundled workflow skills (review, ship, qa, etc.)** | ❌ | ✅ | — (we're ahead) |
| **Permission gate (interactive approval)** | ❌ | ✅ | — (we're ahead) |

---

## Deep Dive: What to Implement

### 1. 🔴 Critical Bugs (fix first)

#### a. Message Chunking
Max's `formatter.ts` splits messages at newlines/spaces respecting Telegram's 4096-char limit.[^1] Our `streaming.ts` edits a single message, which will silently fail or throw an unhandled error on any response longer than 4096 chars (common with code dumps, long analysis).

**Fix:** Port `chunkMessage()` from `src/telegram/formatter.ts:1-36`.[^2] When a response exceeds 4096 chars, send multiple messages instead of one edit.

#### b. Unhandled Rejection Guard
Max registers `process.on("unhandledRejection", ...)` and `process.on("uncaughtException", ...)` so the daemon stays alive through unexpected errors.[^3] Our process crashes entirely on any unhandled promise rejection. A broken tool call or failed MCP request will kill the bot.

**Fix:** Add to `src/index.ts`:
```typescript
process.on("unhandledRejection", (reason) => {
  console.error("[bds] Unhandled rejection (kept alive):", reason);
});
process.on("uncaughtException", (err) => {
  console.error("[bds] Uncaught exception — shutting down:", err);
  process.exit(1);
});
```

#### c. `infiniteSessions` Config
Max passes `infiniteSessions: { enabled: true, backgroundCompactionThreshold: 0.80, bufferExhaustionThreshold: 0.95 }` to `createSession()`.[^4] Without this, our session context window will fill up and the SDK will either error or truncate silently, especially in long conversations or when large file reads go through the browser tools.

**Fix:** Add to `_createOrResumeSession()` in `src/copilot/manager.ts`.

---

### 2. 🔴 High Priority: Long-Term Memory System

Max stores memories in SQLite (`better-sqlite3`) with a structured schema.[^5]

**Schema:**
```sql
CREATE TABLE memories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT CHECK(category IN ('preference', 'fact', 'project', 'person', 'routine')),
  content TEXT NOT NULL,
  source TEXT DEFAULT 'user',  -- 'user' | 'auto'
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  last_accessed DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

**Three tools:** `remember(category, content)`, `recall(keyword?, category?)`, `forget(id)`.[^6]

**Memory injection:** On session create/resume, the full memory summary is built from the DB and passed to `systemMessage.content`.[^7] This means the AI "remembers" preferences, project info, and routines even after a session reset.

**Proactive auto-memory:** The system prompt instructs the AI to call `remember` with `source: "auto"` whenever the user mentions preferences, projects, or people — without asking.[^8]

**What to build:**
- Replace `src/session-store.ts` (file-based) with `src/store/db.ts` (SQLite via better-sqlite3)
- Add `memories` table and `conversation_log` table (for session recovery)
- Add 3 memory tools to `src/tools/index.ts`
- Build memory summary and inject into session system message
- Add `/memory` Telegram command

---

### 3. 🔴 High Priority: Conversation Logging + Session Recovery

When a Copilot session dies (SDK crash, container restart, OOM), Max doesn't lose context. It logs every turn to `conversation_log` and on new session creation, injects the last N turns as a system message.[^9]

**Injection code from `orchestrator.ts`:**
```typescript
await session.sendAndWait({
  prompt: `[System: Session recovered] Your previous session was lost. Here's the recent
conversation for context — do NOT respond to these messages, just absorb the context silently:\n\n
${recentHistory}\n\n(End of recovery context. Wait for the next real message.)`,
});
```

This is invisible to the user but means the AI can pick up mid-conversation without asking "what were we talking about?"

**What to build:** Add `conversation_log` table, log every user+assistant turn in `manager.ts`, inject on session recreation.

---

### 4. 🟡 Medium Priority: Automatic Model Router

Max runs a dedicated **classifier session** (GPT-4.1, no streaming, 8s timeout) that classifies every incoming message as FAST / STANDARD / PREMIUM, then switches the orchestrator model accordingly.[^10]

**Tier mapping:**
| Tier | Model | When |
|------|-------|------|
| FAST | `gpt-4.1` | Greetings, ack, trivial facts |
| STANDARD | `claude-sonnet-4.6` | Coding, tool use, moderate reasoning |
| PREMIUM | `claude-opus-4.6` | Architecture, deep analysis, multi-step |

**Design override:** UI/UX/CSS keywords always escalate to Premium regardless of classifier.[^11]

**Cooldown:** Switches are delayed by 2 messages to prevent rapid model flapping.[^12]

**Indicator:** Every response is tagged `⚡ auto · gpt-4.1` so the user sees which model answered.[^13]

**Cost impact:** For a personal assistant, most messages are "what time is it?" / "thanks" / "go ahead" — FAST tier saves ~80% of cost on casual exchanges.

**What to build:** `src/copilot/router.ts` + `src/copilot/classifier.ts` (can be ported almost verbatim). Add `toggle_auto` and `list_models` tools.

---

### 5. 🟡 Medium Priority: Message Queue + Cancellation

Max serializes all messages through a queue so concurrent sends don't corrupt the session state.[^14] It also supports `session.abort()` to cancel in-flight requests.[^15]

Our current implementation (`manager.ask()`) has no queueing — if two Telegram messages arrive while a response is streaming, both call `session.sendAndWait()` simultaneously, which is undefined behavior on the SDK.

**What to build:**
- In-memory queue in `CopilotManager` or at the handler level
- `/cancel` command that calls `session.abort()`
- Track `currentCallback` so cancel knows what to stop

---

### 6. 🟡 Medium Priority: Better Telegram Formatter

Max's `formatter.ts` is a 140-line markdown converter that handles the MarkdownV2 format properly.[^16] Our current approach:
- Sends "⏳ _thinking…_" then edits in place
- Uses no escaping — any `(`, `)`, `!`, `.`, etc. in the response body causes a 400 error from Telegram's parser (this is the bug you already hit in this session)

Max's approach:
1. Stash code blocks and inline code (protect from processing)
2. Convert markdown tables → mobile-friendly `*Name* — value · value` list
3. Convert headers → bold
4. Escape all special chars via `escapeSegment()`
5. Restore bold/italic with properly escaped inner text
6. Restore code blocks unchanged
7. Chunk to 4096 chars
8. Falls back to plain text if MarkdownV2 send fails

**What to build:** Port `src/telegram/formatter.ts` and use `toTelegramMarkdown()` before every `ctx.reply()`.

---

### 7. 🟡 Medium Priority: Worker Session Architecture

This is Max's biggest architectural feature. The orchestrator doesn't do coding work itself — it **delegates** to worker sessions running in specific directories.[^17]

**Worker creation:**
```typescript
create_worker_session({
  name: "auth-fix",
  workingDir: "~/dev/myapp",
  initial_prompt: "Fix the JWT expiry bug in src/auth/token.ts"
})
// Returns immediately — worker runs in background
```

**Worker tools available:** `create_worker_session`, `send_to_worker`, `list_sessions`, `check_session_status`, `kill_session`, `list_machine_sessions`, `attach_machine_session`.[^18]

**Completion loop:** When a worker finishes, it calls `feedBackgroundResult()` which injects the result back into the orchestrator as a new turn tagged `[Background task completed]`, which then notifies Telegram proactively.[^19]

**Machine sessions:** `list_machine_sessions` calls `client.listSessions()` to find ALL Copilot sessions on the machine — VS Code, terminal, etc. — and `attach_machine_session` adds any of them as managed workers.[^20]

**What to build:** This is a significant architectural change but unlocks the core value prop — tell the bot "work on the auth bug" from Telegram and it does it in the background while you're at the gym.

---

### 8. 🟡 Medium Priority: Dynamic Skill Creation

Max's `learn_skill` tool writes a new `SKILL.md` to `~/.max/skills/` at runtime.[^21] It also searches `https://skills.sh` for community skills before building from scratch.[^22]

Max tracks **three skill directories**:
1. `<project>/skills/` — bundled (ships with bot)
2. `~/.max/skills/` — user-local (created via `learn_skill`)
3. `~/.agents/skills/` — global (shared across Copilot CLI tools)

Our current implementation only has bundled skills in the project directory.

**What to build:**
- Add `~/.bds/skills/` as a local directory
- Add `learn_skill(slug, name, description, instructions)` tool
- Add `uninstall_skill(slug)` tool
- Update `/skills` command to show source (bundled/local)

---

### 9. 🟡 Medium Priority: Session Health Check

Max runs a 30-second interval that checks `client.getState()` and proactively reconnects if disconnected.[^23] It also coalesces concurrent reset attempts to avoid duplicate client creation.

Our manager has no health monitoring — the bot silently fails until the next user message triggers the `resumeSession` fallback.

**What to build:** Add `setInterval` in `manager.ts` that checks client state and resets if needed.

---

### 10. 🟢 Nice to Have: Typing Indicator

Max calls `ctx.replyWithChatAction("typing")` every 4 seconds while processing, instead of editing a placeholder message.[^24] This:
- Looks more natural (Telegram native UX — "Max is typing...")
- Doesn't create and then orphan placeholder messages
- Works better for short responses

Our current approach creates "⏳ _thinking…_", edits it in place while streaming, then leaves the final edit as the response. This is fine but the typing action is cleaner.

---

### 11. 🟢 Nice to Have: Photo Sending

Max exposes `sendPhoto(path_or_url, caption)` and a corresponding `/send-photo` HTTP endpoint at `http://127.0.0.1:7777/send-photo`.[^25] The system message tells the orchestrator to use `curl` to hit this endpoint when it has an image to share. This is how the browser screenshot tool results can appear in Telegram — navigate to a page, take a screenshot, send to Telegram.

**What to build:** A `bot.api.sendPhoto()` wrapper + a way for tools to trigger it. Our browser_screenshot tool currently returns base64 data or saves to disk but can't push to Telegram.

---

## Recommended Implementation Order

**Sprint 1 — Fix before using in production:**
1. `infiniteSessions` config (10 min change, prevents silent context loss)
2. Unhandled rejection guard (5 min, prevents crashes)  
3. Message chunking (2h, prevents 400 errors on long responses)
4. Better MarkdownV2 formatter (3h, the parentheses-crash bug you already hit)

**Sprint 2 — Makes it actually useful:**
5. SQLite store: memories + conversation_log (1 day)
6. `remember`/`recall`/`forget` tools (2h)
7. `/memory` Telegram command (30 min)
8. Memory injection into system message (1h)
9. Conversation logging + session recovery injection (2h)

**Sprint 3 — Smarter and cheaper:**
10. Message queue (2h)
11. Message cancellation `/cancel` (1h)
12. Session health check (1h)
13. Auto model router + classifier (4h)

**Sprint 4 — Power features:**
14. Worker session spawning (1-2 days — significant architecture)
15. Dynamic skill creation via `learn_skill` (3h)
16. Proactive notifications (tied to workers, 2h)
17. Photo sending from tools to Telegram (2h)

---

## What We Have That Max Doesn't

Worth keeping and developing further:

| Feature | Description |
|---------|-------------|
| **Multi-agent personas** | AGENT.md system — switch between different AI personalities with `/agent`. Max is a single hardcoded persona. |
| **Permission gating** | Interactive Telegram approval buttons before shell/file/MCP actions. Max uses `approveAll`. This is more secure for shared/sensitive environments. |
| **Playwright browser tools** | 8 native tools baked in. Max relies on SKILL.md skills that call external binaries. |
| **Bundled workflow skills** | review, ship, qa, retro, plan-eng-review, etc. Max ships with only `find-skills` and `gogcli`. |
| **Per-agent tool whitelisting** | `tools.json` per agent restricts which tools each persona can use. Max has no such restriction. |

---

## Key Repositories Summary

| Repository | Purpose | Key Files |
|------------|---------|-----------|
| [`burkeholland/max`](https://github.com/burkeholland/max) | Reference implementation | `src/copilot/orchestrator.ts`, `src/copilot/tools.ts`, `src/store/db.ts` |
| [`github/copilot-sdk`](https://github.com/github/copilot-sdk) | SDK used by both | TypeScript types, session API |
| [`garrytan/gstack`](https://github.com/garrytan/gstack) | Source of workflow skills | SKILL.md files (shipped into our `skills/`) |

---

## Confidence Assessment

- **High confidence**: All findings are from direct file reads of the `burkeholland/max` source code at commit `e0761c2`. Feature presence/absence is verified from code, not documentation.
- **High confidence**: bds-copilot-claw analysis is from direct reads of `/workspaces/billiondollarsolo/bds-copilot-claw/src/**`.
- **Medium confidence**: Priority recommendations are engineering judgment. The "worker session" architecture may take longer than estimated since it requires restructuring `CopilotManager`.
- **Assumption**: Max is the upstream project this was built from. The user confirmed this ("this was the example we were kind of building off of").

---

## Footnotes

[^1]: `src/telegram/formatter.ts:1-36` — `chunkMessage()` splits at `\n`, then space, then hard cut at 4096.
[^2]: `src/telegram/formatter.ts:5` — `const TELEGRAM_MAX_LENGTH = 4096`
[^3]: `src/daemon.ts:126-131` — `process.on("unhandledRejection", ...)` and `process.on("uncaughtException", ...)` handlers.
[^4]: `src/copilot/orchestrator.ts:116-119` — `infiniteSessions: { enabled: true, backgroundCompactionThreshold: 0.80, bufferExhaustionThreshold: 0.95 }` passed to both `createSession` and `resumeSession`.
[^5]: `src/store/db.ts:37-49` — `memories` table schema with categories enum.
[^6]: `src/copilot/tools.ts:477-544` — `remember`, `recall`, `forget` tool definitions.
[^7]: `src/copilot/orchestrator.ts:109` — `getMemorySummary()` result passed to `systemMessage.content`.
[^8]: `src/copilot/system-message.ts` — "When the user shares preferences, project details, people info, or routines, proactively use `remember` (with source "auto") so you don't forget. Don't ask for permission — just save it."
[^9]: `src/copilot/orchestrator.ts:148-164` — `getRecentConversation(10)` injected as a non-responding system turn on new session creation.
[^10]: `src/copilot/classifier.ts` — Dedicated GPT-4.1 classifier session with 8s timeout, returns FAST/STANDARD/PREMIUM.
[^11]: `src/copilot/router.ts:47-57` — Override rule for design keywords → `claude-opus-4.6`.
[^12]: `src/copilot/router.ts:131-136` — `cooldownMessages: 2` prevents switching more than once every 2 messages.
[^13]: `src/telegram/bot.ts:108-113` — Appends `⚡ auto · ${routeResult.model}` to every Telegram message.
[^14]: `src/copilot/orchestrator.ts:64-73` — `messageQueue: QueuedMessage[]` array with `processing` flag.
[^15]: `src/copilot/orchestrator.ts:233-250` — `cancelCurrentMessage()` calls `orchestratorSession.abort()`.
[^16]: `src/telegram/formatter.ts:55-140` — `toTelegramMarkdown()` full implementation.
[^17]: `src/copilot/tools.ts:56-140` — `create_worker_session` tool with `initial_prompt` that runs in background.
[^18]: `src/copilot/tools.ts:56-555` — All 14 tool definitions including session management and machine session tools.
[^19]: `src/copilot/orchestrator.ts:81-92` — `feedBackgroundResult()` injects completion back into orchestrator.
[^20]: `src/copilot/tools.ts:239-340` — `list_machine_sessions` and `attach_machine_session` using `client.listSessions()`.
[^21]: `src/copilot/skills.ts:88-119` — `createSkill()` writes SKILL.md to `~/.max/skills/`.
[^22]: `src/copilot/system-message.ts` — "Search skills.sh first … thousands of community-built skills exist."
[^23]: `src/copilot/orchestrator.ts:96-108` — `startHealthCheck()` sets 30s interval calling `ensureClient()`.
[^24]: `src/telegram/bot.ts:77-86` — `startTyping()` calls `replyWithChatAction("typing")` every 4s.
[^25]: `src/api/server.ts:157-175` — `/send-photo` endpoint; `src/telegram/bot.ts:163-178` — `sendPhoto()`.
