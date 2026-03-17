import "dotenv/config";
import { readFileSync, existsSync } from "fs";
import { resolve, dirname, join } from "path";
import { fileURLToPath } from "url";
import type { MCPServerConfig } from "@github/copilot-sdk";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

// BILLIONBOT_HOME: single directory for all runtime data + shipped config.
// Auto-detects /billionbot (Docker) vs ./billionbot (local).
const DEFAULT_BOT_HOME = existsSync("/billionbot")
  ? "/billionbot"
  : resolve(ROOT, "billionbot");

function requireEnv(name: string): string {
  const val = process.env[name];
  if (!val) throw new Error(`Missing required environment variable: ${name}`);
  return val;
}

export type NamedMCPServerConfig = MCPServerConfig & { name: string };

function loadMcpServers(botHome: string): Record<string, MCPServerConfig> {
  try {
    const raw = readFileSync(join(botHome, "mcp-servers.json"), "utf-8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      console.warn("[config] mcp-servers.json must be an array — ignoring");
      return {};
    }
    const result: Record<string, MCPServerConfig> = {};
    for (const entry of parsed as NamedMCPServerConfig[]) {
      const { name, ...rest } = entry;
      if (!name) {
        console.warn("[config] MCP server entry missing 'name' field — skipping");
        continue;
      }
      result[name] = rest as MCPServerConfig;
    }
    return result;
  } catch {
    return {};
  }
}

export interface RouterModels {
  fast: string;
  standard: string;
  premium: string;
}

export interface Config {
  telegramBotToken: string;
  allowedUserId: number;
  copilotModel: string;
  defaultAgent: string | null;
  skillDirectories: string[];
  mcpServers: Record<string, MCPServerConfig>;
  persistModel?: boolean;
  // Auto-router
  routerEnabled: boolean;
  routerModels: RouterModels;
  classifierModel: string;
  routerCooldown: number;
  // Storage
  logMaxTurns: number;
  // Paths
  botHome: string;
  workspaceDir: string;
}

let _config: Config | null = null;

export function loadConfig(): Config {
  if (_config) return _config;

  const allowedUserIdRaw = requireEnv("TELEGRAM_ALLOWED_USER_ID");
  const allowedUserId = parseInt(allowedUserIdRaw, 10);
  if (isNaN(allowedUserId)) {
    throw new Error(
      `TELEGRAM_ALLOWED_USER_ID must be a numeric Telegram user ID, got: ${allowedUserIdRaw}`
    );
  }

  const botHome = process.env.BILLIONBOT_HOME ?? DEFAULT_BOT_HOME;
  const skillsDir = join(botHome, "skills");

  _config = {
    telegramBotToken: requireEnv("TELEGRAM_BOT_TOKEN"),
    allowedUserId,
    copilotModel: process.env.COPILOT_MODEL ?? "gpt-5.4",
    defaultAgent: process.env.DEFAULT_AGENT?.trim() || null,
    skillDirectories: existsSync(skillsDir) ? [skillsDir] : [],
    mcpServers: loadMcpServers(botHome),
    persistModel: true,
    routerEnabled: (process.env.ROUTER_ENABLED ?? "true") !== "false",
    routerModels: {
      fast: process.env.ROUTER_MODEL_FAST ?? "gpt-4.1",
      standard: process.env.ROUTER_MODEL_STANDARD ?? "claude-sonnet-4.6",
      premium: process.env.ROUTER_MODEL_PREMIUM ?? "claude-opus-4.6",
    },
    classifierModel: process.env.ROUTER_CLASSIFIER_MODEL ?? "gpt-4.1",
    routerCooldown: parseInt(process.env.ROUTER_COOLDOWN ?? "2", 10),
    logMaxTurns: parseInt(process.env.LOG_MAX_TURNS ?? "200", 10),
    botHome,
    workspaceDir: process.env.WORKSPACE_DIR ?? join(botHome, "workspace"),
  };

  return _config;
}

export function updateModel(model: string): void {
  if (!_config) throw new Error("Config not loaded");
  _config = { ..._config, copilotModel: model };
}
