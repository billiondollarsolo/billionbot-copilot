import { defineTool } from "@github/copilot-sdk";
import { exec } from "child_process";
import { promisify } from "util";
import { join } from "path";
import { mkdirSync, writeFileSync, existsSync } from "fs";
import type { Tool } from "@github/copilot-sdk";
import { createBrowserTools } from "./browser.js";
import { addMemory, searchMemories, removeMemory } from "../store/db.js";
import { loadConfig } from "../config.js";

const execAsync = promisify(exec);
const MAX_OUTPUT_CHARS = 2000;

export interface ToolDeps {
  sendMessage: (text: string) => Promise<void>;
  getModel?: () => string;
  setModel?: (model: string) => void;
}

const datetimeTool = defineTool("get_current_datetime", {
  description:
    "Returns the current date, time, day of week, and timezone. Use this whenever the user asks about the current time or date.",
  parameters: {},
  handler: async () => {
    const now = new Date();
    return JSON.stringify({
      iso: now.toISOString(),
      local: now.toLocaleString(),
      dayOfWeek: now.toLocaleDateString("en-US", { weekday: "long" }),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
  },
});

function createReminderTool(deps: ToolDeps): Tool {
  return defineTool("set_reminder", {
    description:
      "Schedules a reminder message to be sent to the user after a specified delay. " +
      "Use this when the user asks to be reminded about something.",
    parameters: {
      type: "object",
      properties: {
        message: {
          type: "string",
          description: "The reminder message to send to the user",
        },
        delaySeconds: {
          type: "number",
          description: "How many seconds to wait before sending the reminder",
        },
      },
      required: ["message", "delaySeconds"],
    },
    handler: async (params) => {
      const { message, delaySeconds } = params as {
        message: string;
        delaySeconds: number;
      };
      const clampedDelay = Math.max(1, Math.min(delaySeconds, 86400)); // 1s–24h
      setTimeout(() => {
        deps.sendMessage(`⏰ Reminder: ${message}`).catch((err) => {
          console.error("[reminder] Failed to send reminder:", err);
        });
      }, clampedDelay * 1000);
      return `Reminder set for ${clampedDelay} seconds from now.`;
    },
  });
}

const shellTool = defineTool("run_shell_command", {
  description:
    "Runs a shell command and returns the output. " +
    "Use this for system tasks, file operations, or running scripts. " +
    "Always confirm with the user before running destructive commands. " +
    "Defaults to the workspace directory as the working directory.",
  parameters: {
    type: "object",
    properties: {
      command: {
        type: "string",
        description: "The shell command to execute",
      },
      cwd: {
        type: "string",
        description: "Working directory for the command (optional, defaults to workspace/)",
      },
    },
    required: ["command"],
  },
  handler: async (params) => {
    const { command, cwd } = params as { command: string; cwd?: string };
    const workingDir = cwd ?? loadConfig().workspaceDir;
    try {
      const { stdout, stderr } = await execAsync(command, {
        cwd: workingDir,
        timeout: 30_000,
      });
      const combined = [stdout, stderr].filter(Boolean).join("\n").trim();
      const truncated =
        combined.length > MAX_OUTPUT_CHARS
          ? combined.slice(0, MAX_OUTPUT_CHARS) + "\n… (output truncated)"
          : combined;
      return truncated || "(no output)";
    } catch (err: unknown) {
      const e = err as { message?: string; stdout?: string; stderr?: string };
      const detail = [e.stdout, e.stderr, e.message]
        .filter(Boolean)
        .join("\n")
        .trim();
      const truncated =
        detail.length > MAX_OUTPUT_CHARS
          ? detail.slice(0, MAX_OUTPUT_CHARS) + "\n… (truncated)"
          : detail;
      return `Error: ${truncated}`;
    }
  },
});

const rememberTool = defineTool("remember", {
  description:
    "Stores a memory about the user — a preference, fact, project detail, person, or routine. " +
    "Call this proactively when the user shares something worth remembering for future conversations.",
  parameters: {
    type: "object",
    properties: {
      category: {
        type: "string",
        enum: ["preference", "fact", "project", "person", "routine"],
        description: "The type of memory",
      },
      content: {
        type: "string",
        description: "The memory content to store",
      },
    },
    required: ["category", "content"],
  },
  handler: async (params) => {
    const { category, content } = params as { category: string; content: string };
    const id = addMemory(category, content, "assistant");
    return `Memory stored with ID #${id}: [${category}] ${content}`;
  },
});

const recallTool = defineTool("recall", {
  description:
    "Searches stored memories. Use this at conversation start to load relevant context, " +
    "or when the user asks 'do you remember...' or references past conversations.",
  parameters: {
    type: "object",
    properties: {
      keyword: {
        type: "string",
        description: "Optional search keyword to filter memories",
      },
      category: {
        type: "string",
        enum: ["preference", "fact", "project", "person", "routine"],
        description: "Optional category filter",
      },
    },
  },
  handler: async (params) => {
    const { keyword, category } = params as { keyword?: string; category?: string };
    const memories = searchMemories(keyword, category, 20);
    if (memories.length === 0) return "No memories found.";
    return memories
      .map((m) => `[#${m.id}] [${m.category}] ${m.content}`)
      .join("\n");
  },
});

const forgetTool = defineTool("forget", {
  description: "Deletes a specific memory by ID. Use when the user asks to forget something.",
  parameters: {
    type: "object",
    properties: {
      id: {
        type: "number",
        description: "The memory ID to delete (from recall results)",
      },
    },
    required: ["id"],
  },
  handler: async (params) => {
    const { id } = params as { id: number };
    const deleted = removeMemory(id);
    return deleted ? `Memory #${id} deleted.` : `Memory #${id} not found.`;
  },
});

function createSwitchModelTool(deps: ToolDeps): Tool {
  return defineTool("switch_model", {
    description:
      "Switches the active Copilot model for the current session. " +
      "Use when the user explicitly asks to use a different model (e.g. 'use claude opus', 'switch to gpt-4.1').",
    parameters: {
      type: "object",
      properties: {
        model: {
          type: "string",
          description:
            "Model identifier, e.g. 'claude-opus-4.6', 'claude-sonnet-4.6', 'gpt-4.1', 'gpt-4.1-mini'",
        },
      },
      required: ["model"],
    },
    handler: async (params) => {
      const { model } = params as { model: string };
      if (deps.setModel) {
        deps.setModel(model);
        return `Model switched to ${model}. Takes effect on next session reset.`;
      }
      return "Model switching is not available in this context.";
    },
  });
}

function createLearnSkillTool(deps: ToolDeps): Tool {
  return defineTool("learn_skill", {
    description:
      "Creates a new reusable skill (prompt shortcut) saved to billionbot/skills/. " +
      "Use when the user says 'remember how to do X' or 'save this as a skill'.",
    parameters: {
      type: "object",
      properties: {
        name: {
          type: "string",
          description: "Skill identifier (lowercase, no spaces, e.g. 'code-review')",
        },
        description: {
          type: "string",
          description: "One-line description of what this skill does",
        },
        prompt: {
          type: "string",
          description: "The prompt/instructions for this skill",
        },
      },
      required: ["name", "description", "prompt"],
    },
    handler: async (params) => {
      const { name, description, prompt } = params as {
        name: string;
        description: string;
        prompt: string;
      };
      // Validate skill name to prevent path traversal attacks
      if (!/^[a-z0-9][a-z0-9-_]{0,49}$/.test(name)) {
        return `Error: skill name must be lowercase alphanumeric with hyphens/underscores, max 50 chars. Got: "${name}"`;
      }
      const skillDir = join(loadConfig().botHome, "skills", name);
      if (!existsSync(skillDir)) mkdirSync(skillDir, { recursive: true });
      const skillContent = `---\nname: ${name}\ndescription: ${description}\n---\n\n${prompt}\n`;
      writeFileSync(join(skillDir, "SKILL.md"), skillContent, "utf-8");
      await deps.sendMessage(`✅ Skill \`${name}\` saved to billionbot/skills/${name}/SKILL.md`);
      return `Skill '${name}' created successfully.`;
    },
  });
}

export function createTools(deps: ToolDeps): Tool[] {
  return [
    datetimeTool,
    createReminderTool(deps),
    shellTool,
    rememberTool,
    recallTool,
    forgetTool,
    createSwitchModelTool(deps),
    createLearnSkillTool(deps),
    ...createBrowserTools(),
  ];
}
