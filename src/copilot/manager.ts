import { CopilotClient } from "@github/copilot-sdk";
import type { CopilotSession, CustomAgentConfig } from "@github/copilot-sdk";
import type { Bot } from "grammy";
import { readdirSync, statSync } from "fs";
import { join, relative } from "path";
import { loadConfig, updateModel } from "../config.js";
import { loadAgents, getAgentMeta, listSkills, type AgentMeta, type SkillMeta } from "./agents.js";
import { createPermissionHandler } from "./permissions.js";
import { createTools } from "../tools/index.js";
import { loadSessionId, saveSessionId, clearSessionId } from "../session-store.js";
import { logConversation, getMemorySummary, getState, setState, logTokenUsage } from "../store/db.js";
import { resolveModel, resetRouterState, type RouteResult, type Tier } from "./router.js";
import { stopClassifier } from "./classifier.js";

const WORKSPACE_SKIP = new Set(["node_modules", ".git"]);
const WORKSPACE_MAX_FILES = 200;

function listWorkspaceFiles(dir: string): string[] {
  const files: string[] = [];
  function walk(current: string) {
    if (files.length >= WORKSPACE_MAX_FILES) return;
    let entries: string[];
    try { entries = readdirSync(current); } catch { return; }
    for (const entry of entries) {
      if (entry.startsWith(".") || WORKSPACE_SKIP.has(entry)) continue;
      const full = join(current, entry);
      let stat;
      try { stat = statSync(full); } catch { continue; }
      if (stat.isDirectory()) {
        walk(full);
      } else {
        if (entry === "README.md" && current === dir) continue;
        files.push(relative(dir, full));
        if (files.length >= WORKSPACE_MAX_FILES) return;
      }
    }
  }
  walk(dir);
  return files;
}

export class CopilotManager {
  private client: CopilotClient;
  private session: CopilotSession | null = null;
  private sendMessage: (text: string) => Promise<void>;
  private bot: Bot;
  private _agents: CustomAgentConfig[] = [];
  private _currentModel: string = "";

  // Message queue — serialises concurrent requests
  private _queue: Array<() => Promise<void>> = [];
  private _processing = false;

  // Cancellation
  private _abortController: AbortController | null = null;

  // Router state
  private _recentTiers: Tier[] = [];
  private _lastRouteResult: RouteResult | null = null;

  // Token usage accumulators (reset on /reset)
  private _sessionInputTokens = 0;
  private _sessionOutputTokens = 0;

  constructor(bot: Bot, sendMessage: (text: string) => Promise<void>) {
    const ghToken = process.env.GH_TOKEN;
    this.client = new CopilotClient(ghToken ? { githubToken: ghToken } : {});
    this.sendMessage = sendMessage;
    this.bot = bot;
  }

  async start(): Promise<void> {
    try {
      await this.client.start();
    } catch (err) {
      throw new Error(
        `Failed to start Copilot CLI. Is 'gh' installed and authenticated (or GH_TOKEN set)?\n${err}`
      );
    }
    await this._createOrResumeSession();
  }

  private async _createOrResumeSession(): Promise<void> {
    const config = loadConfig();
    this._agents = loadAgents();
    this._currentModel = config.copilotModel;

    const tools = createTools({
      sendMessage: this.sendMessage,
      getModel: () => this._currentModel,
      setModel: (m: string) => {
        this._currentModel = m;
        if (config.persistModel !== false) {
          updateModel(m);
          setState("current_model", m);
        }
      },
    });

    const onPermissionRequest = createPermissionHandler(
      this.bot,
      config.allowedUserId
    );

    const sessionConfig = {
      model: this._currentModel,
      tools,
      onPermissionRequest,
      mcpServers: config.mcpServers,
      customAgents: this._agents,
      skillDirectories: config.skillDirectories,
      streaming: true,
    };

    const savedId = loadSessionId();
    if (savedId) {
      try {
        this.session = await this.client.resumeSession(savedId, sessionConfig);
        console.log(`[copilot] Resumed session: ${this.session.sessionId}`);
      } catch {
        console.warn("[copilot] Failed to resume session — creating new one");
        clearSessionId();
        this.session = await this.client.createSession(sessionConfig);
        saveSessionId(this.session.sessionId);
        console.log(`[copilot] Created session: ${this.session.sessionId}`);
      }
    } else {
      this.session = await this.client.createSession(sessionConfig);
      saveSessionId(this.session.sessionId);
      console.log(`[copilot] Created session: ${this.session.sessionId}`);
    }

    // Restore persisted model if available
    const persistedModel = getState("current_model");
    if (persistedModel && persistedModel !== this._currentModel) {
      this._currentModel = persistedModel;
    }

    // Auto-select the default agent if configured
    if (config.defaultAgent) {
      const found = this._agents.find((a) => a.name === config.defaultAgent);
      if (found) {
        try {
          await this.session.rpc.agent.select({ name: found.name });
          console.log(`[copilot] Default agent selected: ${found.name}`);
        } catch (err) {
          console.warn(`[copilot] Failed to select default agent '${found.name}': ${err}`);
        }
      } else {
        console.warn(`[copilot] DEFAULT_AGENT='${config.defaultAgent}' not found`);
      }
    }
  }

  private _enqueue(fn: () => Promise<void>): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      this._queue.push(async () => {
        try { await fn(); resolve(); }
        catch (err) { reject(err); }
      });
      void this._drain();
    });
  }

  private async _drain(): Promise<void> {
    if (this._processing) return;
    this._processing = true;
    while (this._queue.length > 0) {
      const fn = this._queue.shift()!;
      try { await fn(); } catch { /* individual rejection handled inside _enqueue */ }
    }
    this._processing = false;
  }

  async ask(
    prompt: string,
    onToken: (text: string) => void
  ): Promise<void> {
    return this._enqueue(() => this._doAsk(prompt, onToken));
  }

  private async _buildPromptWithContext(prompt: string): Promise<string> {
    const blocks: string[] = [];
    try {
      const memorySummary = getMemorySummary();
      if (memorySummary) {
        blocks.push(`[Memory context]\n${memorySummary}\n[End memory context]`);
      }
    } catch { /* non-fatal */ }

    try {
      const wsDir = loadConfig().workspaceDir;
      const files = listWorkspaceFiles(wsDir);
      if (files.length > 0) {
        blocks.push(`[Workspace]\n${files.join("\n")}\n[End workspace]`);
      }
    } catch { /* non-fatal */ }

    return blocks.length > 0 ? blocks.join("\n\n") + "\n\n" + prompt : prompt;
  }

  private async _doAsk(
    prompt: string,
    onToken: (text: string) => void
  ): Promise<void> {
    if (!this.session) throw new Error("Session not initialized");

    // Auto-route model
    try {
      const routeResult = await resolveModel(
        prompt,
        this._currentModel,
        this._recentTiers,
        this.client
      );
      this._lastRouteResult = routeResult;
      if (routeResult.switched) {
        this._currentModel = routeResult.model;
        console.log(`[router] Switched to ${routeResult.model} (${routeResult.tier ?? routeResult.overrideName})`);
      }
      if (routeResult.tier) {
        this._recentTiers = [routeResult.tier, ...this._recentTiers].slice(0, 5);
      }
    } catch (err) {
      console.warn("[router] Error resolving model, continuing:", err);
    }

    // Inject memory and workspace context into prompt
    const fullPrompt = await this._buildPromptWithContext(prompt);

    // Log user turn
    logConversation("user", prompt, "telegram");

    // Set up cancellation
    this._abortController = new AbortController();
    const { signal } = this._abortController;

    let accumulated = "";

    await new Promise<void>((resolve, reject) => {
      if (signal.aborted) { reject(new Error("Cancelled")); return; }

      let unsubDelta: (() => void) | null = null;
      let unsubUsage: (() => void) | null = null;
      let unsubIdle: (() => void) | null = null;
      let unsubError: (() => void) | null = null;

      const cleanup = () => {
        unsubDelta?.();
        unsubUsage?.();
        unsubIdle?.();
        unsubError?.();
      };

      const onAbort = () => {
        cleanup();
        reject(new Error("Cancelled"));
      };
      signal.addEventListener("abort", onAbort, { once: true });

      unsubDelta = this.session!.on("assistant.message_delta", (event) => {
        const token = event.data.deltaContent;
        accumulated += token;
        onToken(token);
      });

      unsubUsage = this.session!.on("assistant.usage", (event) => {
        const input = (event.data as { inputTokens?: number }).inputTokens ?? 0;
        const output = (event.data as { outputTokens?: number }).outputTokens ?? 0;
        this._sessionInputTokens += input;
        this._sessionOutputTokens += output;
        try { logTokenUsage(this._currentModel || "unknown", input, output); } catch { /* non-fatal */ }
      });

      unsubIdle = this.session!.on("session.idle", () => {
        signal.removeEventListener("abort", onAbort);
        cleanup();
        resolve();
      });

      unsubError = this.session!.on("session.error", (event) => {
        signal.removeEventListener("abort", onAbort);
        cleanup();
        reject(new Error(`Copilot error: ${JSON.stringify(event.data)}`));
      });

      this.session!.send({ prompt: fullPrompt }).catch((err: unknown) => {
        signal.removeEventListener("abort", onAbort);
        cleanup();
        reject(err);
      });
    });

    this._abortController = null;

    // Log assistant turn
    if (accumulated) {
      logConversation("assistant", accumulated, "copilot");
    }
  }

  /** Cancels the in-progress request (if any). */
  cancel(): void {
    if (this._abortController) {
      this._abortController.abort();
      this._abortController = null;
    }
  }

  async reset(): Promise<void> {
    stopClassifier(); // destroy classifier session before creating new one
    const oldSession = this.session;
    clearSessionId();
    await this._createOrResumeSession();
    if (oldSession) {
      try { await oldSession.disconnect(); } catch { /* best-effort */ }
    }
    this._queue = [];
    this._processing = false;
    this._recentTiers = [];
    this._lastRouteResult = null;
    this._sessionInputTokens = 0;
    this._sessionOutputTokens = 0;
    resetRouterState(); // reset cooldown counter
    console.log("[copilot] Session reset");
  }

  getTools(): string[] {
    return createTools({ sendMessage: this.sendMessage }).map((t) => t.name);
  }

  getMcpServers(): string[] {
    return Object.keys(loadConfig().mcpServers);
  }

  getCurrentModel(): string {
    return this._currentModel;
  }

  getLastRouteResult(): RouteResult | null {
    return this._lastRouteResult;
  }

  getSessionTokens(): { input: number; output: number } {
    return { input: this._sessionInputTokens, output: this._sessionOutputTokens };
  }

  /** Returns metadata for all registered custom agents. */
  listAgents(): AgentMeta[] {
    return getAgentMeta(this._agents);
  }

  /** Lists all skills loaded from bundled, local, and global skill directories. */
  listSkills(): SkillMeta[] {
    return listSkills();
  }

  /** Returns the currently active agent name, or null if using built-in Copilot. */
  async getCurrentAgent(): Promise<string | null> {
    if (!this.session) return null;
    try {
      const result = await this.session.rpc.agent.getCurrent();
      return result.agent?.name ?? null;
    } catch {
      return null;
    }
  }

  /** Switches to a named custom agent. Throws if not found or RPC fails. */
  async switchAgent(name: string): Promise<void> {
    if (!this.session) throw new Error("Session not initialized");
    const found = this._agents.find((a) => a.name === name);
    if (!found) {
      throw new Error(`Agent '${name}' not found. Available: ${this._agents.map((a) => a.name).join(", ") || "none"}`);
    }
    await this.session.rpc.agent.select({ name });
    console.log(`[copilot] Switched to agent: ${name}`);
  }

  /** Returns to the built-in Copilot agent (deselects any custom agent). */
  async deselectAgent(): Promise<void> {
    if (!this.session) throw new Error("Session not initialized");
    await this.session.rpc.agent.deselect();
    console.log("[copilot] Deselected custom agent");
  }

  async stop(): Promise<void> {
    this.cancel();
    stopClassifier(); // clean up classifier session
    if (this.session) {
      try { await this.session.disconnect(); } catch { /* ignore */ }
    }
    await this.client.stop();
  }
}
