import { readFileSync, readdirSync, existsSync, statSync } from "fs";
import { resolve, dirname, join } from "path";
import { fileURLToPath } from "url";
import { homedir } from "os";
import type { CustomAgentConfig, MCPServerConfig } from "@github/copilot-sdk";

const __dirname = dirname(fileURLToPath(import.meta.url));
export const AGENTS_DIR = resolve(__dirname, "../../agents");
export const SKILLS_DIR = resolve(__dirname, "../../skills");

export interface AgentMeta {
  name: string;
  displayName: string;
  description: string;
}

/**
 * Parses an AGENT.md file into { displayName, description, prompt }.
 *
 * File format:
 *   Line 1:  # Display Name        → displayName
 *   Line 2:  > Short description   → description (optional)
 *   Rest:    prompt content
 */
function parseAgentMd(filePath: string): { displayName: string; description: string; prompt: string } | null {
  let raw: string;
  try {
    raw = readFileSync(filePath, "utf-8").trim();
  } catch {
    return null;
  }
  if (!raw) return null;

  const lines = raw.split("\n");
  let cursor = 0;

  const titleMatch = lines[cursor]?.match(/^#\s+(.+)/);
  const displayName = titleMatch ? titleMatch[1].trim() : "";
  cursor++;

  let description = "";
  const descMatch = lines[cursor]?.match(/^>\s+(.+)/);
  if (descMatch) {
    description = descMatch[1].trim();
    cursor++;
  }

  while (cursor < lines.length && lines[cursor]?.trim() === "") cursor++;
  const prompt = lines.slice(cursor).join("\n").trim();

  if (!prompt) return null;
  return { displayName, description, prompt };
}

/**
 * Loads per-agent MCP servers from agents/<name>/mcp-servers.json.
 * Format: array of { name, ...MCPServerConfig } (same as root mcp-servers.json).
 * Returns empty object if file is missing or invalid.
 */
function loadAgentMcpServers(agentDir: string): Record<string, MCPServerConfig> {
  const filePath = resolve(agentDir, "mcp-servers.json");
  if (!existsSync(filePath)) return {};
  try {
    const parsed = JSON.parse(readFileSync(filePath, "utf-8"));
    if (!Array.isArray(parsed)) return {};
    const result: Record<string, MCPServerConfig> = {};
    for (const entry of parsed) {
      const { name, ...rest } = entry;
      if (name) result[name] = rest as MCPServerConfig;
    }
    return result;
  } catch {
    return {};
  }
}

/**
 * Loads per-agent tool whitelist from agents/<name>/tools.json.
 * Format: JSON array of tool name strings, or null (= all tools).
 * Returns null (all tools) if file is missing or invalid.
 */
function loadAgentTools(agentDir: string): string[] | null {
  const filePath = resolve(agentDir, "tools.json");
  if (!existsSync(filePath)) return null;
  try {
    const parsed = JSON.parse(readFileSync(filePath, "utf-8"));
    if (parsed === null) return null;
    if (Array.isArray(parsed) && parsed.every((t) => typeof t === "string")) {
      return parsed.length > 0 ? parsed : null;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Scans the agents/ directory for agent subdirectories containing AGENT.md.
 * Each directory becomes one CustomAgentConfig.
 *
 * Structure:
 *   agents/
 *     <name>/
 *       AGENT.md           (required — persona/prompt)
 *       mcp-servers.json   (optional — per-agent MCP servers)
 *       tools.json         (optional — tool whitelist; null = all tools)
 */
export function loadAgents(): CustomAgentConfig[] {
  if (!existsSync(AGENTS_DIR)) {
    console.warn("[agents] agents/ directory not found — no custom agents loaded");
    return [];
  }

  let entries: string[];
  try {
    entries = readdirSync(AGENTS_DIR)
      .filter((entry) => {
        const full = resolve(AGENTS_DIR, entry);
        return statSync(full).isDirectory() && existsSync(resolve(full, "AGENT.md"));
      })
      .sort();
  } catch {
    console.warn("[agents] Failed to read agents/ directory");
    return [];
  }

  const agents: CustomAgentConfig[] = [];
  for (const entry of entries) {
    const agentDir = resolve(AGENTS_DIR, entry);
    const parsed = parseAgentMd(resolve(agentDir, "AGENT.md"));
    if (!parsed) {
      console.warn(`[agents] Skipped ${entry}/AGENT.md — empty or invalid`);
      continue;
    }

    const mcpServers = loadAgentMcpServers(agentDir);
    const tools = loadAgentTools(agentDir);

    const config: CustomAgentConfig = {
      name: entry,
      displayName: parsed.displayName || entry,
      description: parsed.description,
      prompt: parsed.prompt,
      ...(Object.keys(mcpServers).length > 0 && { mcpServers }),
      ...(tools !== null && { tools }),
    };

    agents.push(config);
    console.log(`[agents] Loaded: ${entry} (${config.displayName})`);
  }
  return agents;
}

/**
 * Returns lightweight metadata for all agents (no prompt content).
 */
export function getAgentMeta(agents: CustomAgentConfig[]): AgentMeta[] {
  return agents.map(({ name, displayName = name, description = "" }) => ({
    name,
    displayName,
    description,
  }));
}

export interface SkillMeta {
  name: string;
  description: string;
  filePath: string;
  source: "bundled" | "local" | "global";
}

/**
 * Parses the YAML frontmatter from a SKILL.md file.
 * Returns name + description, or null if unparseable.
 */
function parseSkillFrontmatter(filePath: string): { name: string; description: string } | null {
  let raw: string;
  try {
    raw = readFileSync(filePath, "utf-8");
  } catch {
    return null;
  }
  const match = raw.match(/^---\n([\s\S]*?)\n---/);
  if (!match) return null;
  const fm = match[1];
  const name = fm.match(/^name:\s*(.+)$/m)?.[1]?.trim() ?? "";
  // description may be a multiline block scalar (| or >)
  const descMatch = fm.match(/^description:\s*\|?\s*\n((?:  .+\n?)+)/m);
  const inlineDescMatch = fm.match(/^description:\s*(.+)$/m);
  const description = descMatch
    ? descMatch[1].replace(/^  /gm, "").trim()
    : (inlineDescMatch?.[1]?.trim() ?? "");
  if (!name) return null;
  return { name, description };
}

const BUNDLED_SKILLS_DIR = SKILLS_DIR;
const LOCAL_SKILLS_DIR = join(homedir(), ".bds", "skills");
const GLOBAL_SKILLS_DIR = join(homedir(), ".agents", "skills");

/**
 * Scans bundled, local (~/.bds/skills/), and global (~/.agents/skills/) skill
 * directories for subdirectories containing SKILL.md.
 * Returns metadata for all found skills, tagged with their source.
 */
export function listSkills(): SkillMeta[] {
  const dirSources: Array<{ dir: string; source: SkillMeta["source"] }> = [
    { dir: BUNDLED_SKILLS_DIR, source: "bundled" },
    { dir: LOCAL_SKILLS_DIR, source: "local" },
    { dir: GLOBAL_SKILLS_DIR, source: "global" },
  ];

  const skills: SkillMeta[] = [];
  for (const { dir, source } of dirSources) {
    if (!existsSync(dir)) continue;
    let entries: string[];
    try {
      entries = readdirSync(dir).filter((e) => {
        const full = resolve(dir, e);
        return statSync(full).isDirectory() && existsSync(resolve(full, "SKILL.md"));
      });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const skillFile = resolve(dir, entry, "SKILL.md");
      const meta = parseSkillFrontmatter(skillFile);
      if (meta) skills.push({ ...meta, filePath: skillFile, source });
    }
  }
  return skills.sort((a, b) => a.name.localeCompare(b.name));
}


