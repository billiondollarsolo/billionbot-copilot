import { approveAll } from "@github/copilot-sdk";
import type { CopilotClient, CopilotSession } from "@github/copilot-sdk";
import { loadConfig } from "../config.js";
import type { Tier } from "./router.js";

const CLASSIFY_TIMEOUT_MS = 8_000;

const SYSTEM_PROMPT = `You are a message complexity classifier. Your ONLY job is to classify incoming messages into one tier. Respond with ONLY the tier name — nothing else.

Tiers:
- FAST: Greetings, thanks, acknowledgments, simple yes/no, trivial factual questions ("what time is it?", "hello", "thanks"), casual chat with no technical depth.
- STANDARD: Coding tasks, file operations, tool usage requests, moderate reasoning, questions about technical topics, requests to create/check/manage things.
- PREMIUM: Complex architecture decisions, deep analysis, multi-step reasoning, comparing trade-offs, detailed explanations of complex topics, debugging intricate issues.

Rules:
- If unsure, respond STANDARD (it is the safe default).
- Respond with exactly one word: FAST, STANDARD, or PREMIUM.`;

let classifierSession: CopilotSession | undefined;
let sessionClient: CopilotClient | undefined;

async function ensureSession(client: CopilotClient): Promise<CopilotSession> {
  if (classifierSession && sessionClient === client) return classifierSession;
  if (classifierSession) { classifierSession.destroy().catch(() => {}); classifierSession = undefined; }
  classifierSession = await client.createSession({
    model: loadConfig().classifierModel,
    streaming: false,
    systemMessage: { content: SYSTEM_PROMPT },
    onPermissionRequest: approveAll,
  });
  sessionClient = client;
  return classifierSession;
}

const TIER_MAP: Record<string, Tier> = { FAST: "fast", STANDARD: "standard", PREMIUM: "premium" };

export async function classifyWithLLM(client: CopilotClient, message: string): Promise<Tier | null> {
  try {
    const session = await ensureSession(client);
    const result = await session.sendAndWait({ prompt: message }, CLASSIFY_TIMEOUT_MS);
    const raw = (result?.data?.content || "").trim().toUpperCase();
    return TIER_MAP[raw] ?? "standard";
  } catch (err) {
    console.log(`[classifier] Error (fallback): ${err instanceof Error ? err.message : err}`);
    if (classifierSession) { classifierSession.destroy().catch(() => {}); classifierSession = undefined; }
    return null;
  }
}

export function stopClassifier(): void {
  if (classifierSession) { classifierSession.destroy().catch(() => {}); classifierSession = undefined; sessionClient = undefined; }
}
