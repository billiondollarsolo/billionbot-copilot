import "dotenv/config";
import { readFileSync, existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import type { MCPServerConfig } from "@github/copilot-sdk";
import { SKILLS_DIR } from "./copilot/agents.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

function requireEnv(name: string): string {
  const val = process.env[name];
  if (!val) throw new Error(`Missing required environment variable: ${name}`);
  return val;
}

// mcp-servers.json is an array of { name, ...MCPServerConfig }
// We convert to Record<string, MCPServerConfig> for the SDK
export type NamedMCPServerConfig = MCPServerConfig & { name: string };

function loadMcpServers(): Record<string, MCPServerConfig> {
  try {
    const raw = readFileSync(resolve(ROOT, "mcp-servers.json"), "utf-8");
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

export interface Config {
  telegramBotToken: string;
  allowedUserId: number;
  copilotModel: string;
  defaultAgent: string | null;
  skillDirectories: string[];
  mcpServers: Record<string, MCPServerConfig>;
  persistModel?: boolean;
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

  _config = {
    telegramBotToken: requireEnv("TELEGRAM_BOT_TOKEN"),
    allowedUserId,
    copilotModel: process.env.COPILOT_MODEL ?? "gpt-5.2-codex",
    defaultAgent: process.env.DEFAULT_AGENT?.trim() || null,
    skillDirectories: existsSync(SKILLS_DIR) ? [SKILLS_DIR] : [],
    mcpServers: loadMcpServers(),
    persistModel: true,
  };

  return _config;
}

export function updateModel(model: string): void {
  if (!_config) throw new Error("Config not loaded");
  _config = { ..._config, copilotModel: model };
}
