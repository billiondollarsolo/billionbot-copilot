import { getState, setState } from "../store/db.js";
import { classifyWithLLM } from "./classifier.js";
import { loadConfig } from "../config.js";
import type { CopilotClient } from "@github/copilot-sdk";

export type Tier = "fast" | "standard" | "premium";

export interface OverrideRule {
  name: string;
  keywords: string[];
  model: string;
}

export interface RouterConfig {
  enabled: boolean;
  tierModels: Record<Tier, string>;
  overrides: OverrideRule[];
  cooldownMessages: number;
}

export interface RouteResult {
  model: string;
  tier: Tier | null;
  overrideName?: string;
  switched: boolean;
  routerMode: "auto" | "manual";
}

function buildDefaultConfig(): RouterConfig {
  const cfg = loadConfig();
  return {
    enabled: cfg.routerEnabled,
    tierModels: { ...cfg.routerModels },
    overrides: [
      {
        name: "design",
        keywords: ["design", "ui", "ux", "css", "layout", "styling", "visual", "mockup", "wireframe", "tailwind", "responsive"],
        model: cfg.routerModels.premium,
      },
    ],
    cooldownMessages: cfg.routerCooldown,
  };
}

let messagesSinceSwitch = 0;

/** Reset router cooldown state — call on session reset. */
export function resetRouterState(): void {
  messagesSinceSwitch = 0;
}

const FOLLOW_UP_PATTERNS = [
  "yes", "no", "do it", "go ahead", "sure", "sounds good", "looks good",
  "perfect", "+1", "please", "yep", "yup", "nope", "nah", "ok", "okay",
  "got it", "cool", "nice", "great", "alright", "right",
];

function sanitize(prompt: string): string {
  return prompt
    .replace(/^\[via telegram\]\s*/i, "")
    .replace(/^\[via tui\]\s*/i, "")
    .trim();
}

function wordMatch(text: string, keyword: string): boolean {
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${escaped}\\b`, "i").test(text);
}

export function getRouterConfig(): RouterConfig {
  const defaults = buildDefaultConfig();
  const stored = getState("router_config");
  if (stored) {
    try {
      return { ...defaults, ...JSON.parse(stored) };
    } catch {
      return { ...defaults };
    }
  }
  return { ...defaults };
}

export function updateRouterConfig(partial: Partial<RouterConfig>): RouterConfig {
  const current = getRouterConfig();
  const merged: RouterConfig = {
    ...current,
    ...partial,
    tierModels: { ...current.tierModels, ...(partial.tierModels ?? {}) },
    overrides: partial.overrides ?? current.overrides,
  };
  setState("router_config", JSON.stringify(merged));
  return merged;
}

async function classifyMessage(prompt: string, recentTiers: Tier[], client?: CopilotClient): Promise<Tier> {
  const text = sanitize(prompt);
  const lower = text.toLowerCase();
  if (lower.startsWith("[background task completed]")) return "standard";
  if (text.length < 20 && recentTiers.length > 0) {
    const isFollowUp = FOLLOW_UP_PATTERNS.some(p => lower === p || lower === p + ".");
    if (isFollowUp) return recentTiers[0];
  }
  if (client) {
    const tier = await classifyWithLLM(client, text);
    if (tier) { console.log(`[router] Classifier: ${tier}`); return tier; }
  }
  console.log(`[router] Classifier fallback: standard`);
  return "standard";
}

export async function resolveModel(
  prompt: string,
  currentModel: string,
  recentTiers: Tier[],
  client?: CopilotClient,
): Promise<RouteResult> {
  const config = getRouterConfig();
  if (!config.enabled) {
    messagesSinceSwitch = 0;
    return { model: currentModel, tier: null, switched: false, routerMode: "manual" };
  }
  const text = sanitize(prompt);
  // Check overrides first
  for (const rule of config.overrides) {
    if (rule.keywords.some(kw => wordMatch(text, kw))) {
      const switched = rule.model !== currentModel;
      if (switched) messagesSinceSwitch = 0;
      return { model: rule.model, tier: null, overrideName: rule.name, switched, routerMode: "auto" };
    }
  }
  const tier = await classifyMessage(prompt, recentTiers, client);
  const targetModel = config.tierModels[tier];
  const wouldSwitch = targetModel !== currentModel;
  if (wouldSwitch && messagesSinceSwitch < config.cooldownMessages) {
    messagesSinceSwitch++;
    return { model: currentModel, tier, switched: false, routerMode: "auto" };
  }
  if (wouldSwitch) messagesSinceSwitch = 0; else messagesSinceSwitch++;
  return { model: targetModel, tier, switched: wouldSwitch, routerMode: "auto" };
}
