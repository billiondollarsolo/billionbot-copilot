import type { Context } from "grammy";
import type { CopilotManager } from "../copilot/manager.js";
import { toTelegramMarkdown, chunkMessage } from "./formatter.js";

export async function streamToTelegram(
  ctx: Context,
  manager: CopilotManager,
  prompt: string
): Promise<void> {
  const chatId = ctx.chat!.id;

  // Show typing indicator while collecting response
  let typingInterval: ReturnType<typeof setInterval> | null = setInterval(() => {
    ctx.api.sendChatAction(chatId, "typing").catch(() => {});
  }, 4000);
  // Send initial typing action immediately
  ctx.api.sendChatAction(chatId, "typing").catch(() => {});

  let accumulated = "";
  try {
    await manager.ask(prompt, (token) => {
      accumulated += token;
    });
  } finally {
    if (typingInterval) { clearInterval(typingInterval); typingInterval = null; }
  }

  const raw = accumulated.trim() || "_(no response)_";
  const formatted = toTelegramMarkdown(raw);
  const chunks = chunkMessage(formatted);

  for (const chunk of chunks) {
    try {
      await ctx.reply(chunk, { parse_mode: "MarkdownV2" });
    } catch {
      // If MarkdownV2 fails, fall back to plain text
      try {
        await ctx.reply(raw.slice(0, 4096));
      } catch (fallbackErr) {
        console.error("[streaming] Failed to send message:", fallbackErr);
      }
      break;
    }
  }
}
