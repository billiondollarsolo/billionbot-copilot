import { Bot, InlineKeyboard } from "grammy";
import type { PermissionHandler, PermissionRequest } from "@github/copilot-sdk";

type PendingResolve = (approved: boolean) => void;
const pending = new Map<string, PendingResolve>();

const PERMISSION_TIMEOUT_MS = 30_000;
let handlerRegistered = false;

function describeRequest(request: PermissionRequest): string {
  switch (request.kind) {
    case "shell":
      return `🔧 Run shell command`;
    case "write":
      return `📝 Write to file`;
    case "read":
      return `📖 Read file`;
    case "mcp":
      return `🔌 Call MCP tool`;
    case "url":
      return `🌐 Fetch URL`;
    case "custom-tool":
      return `⚙️ Run custom tool`;
    default:
      return `❓ Action: ${request.kind}`;
  }
}

export function createPermissionHandler(
  bot: Bot,
  allowedUserId: number
): PermissionHandler {
  // Guard: only register the bot listener once across all calls (e.g. reset())
  if (!handlerRegistered) {
    handlerRegistered = true;
    bot.on("callback_query:data", async (ctx) => {
      const data = ctx.callbackQuery.data;
      if (!data.startsWith("perm:")) return;

      // Explicit auth check — defence-in-depth beyond the whitelist middleware
      if (ctx.from?.id !== allowedUserId) {
        await ctx.answerCallbackQuery({ text: "Unauthorized" });
        return;
      }

      const [, requestId, answer] = data.split(":");
      const resolve = pending.get(requestId);
      if (resolve) {
        pending.delete(requestId);
        resolve(answer === "allow");
      }
      await ctx.answerCallbackQuery();
    });
  }

  return async (request: PermissionRequest) => {
    const requestId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const description = describeRequest(request);

    const keyboard = new InlineKeyboard()
      .text("✅ Allow", `perm:${requestId}:allow`)
      .text("❌ Deny", `perm:${requestId}:deny`);

    await bot.api.sendMessage(
      allowedUserId,
      `🔐 *Permission Request*\n${description}\n\nAllow this action?`,
      {
        parse_mode: "Markdown",
        reply_markup: keyboard,
      }
    );

    const approved = await new Promise<boolean>((resolve) => {
      pending.set(requestId, resolve);
      setTimeout(() => {
        if (pending.delete(requestId)) {
          resolve(false); // timeout → deny
        }
      }, PERMISSION_TIMEOUT_MS);
    });

    return approved
      ? { kind: "approved" as const }
      : { kind: "denied-interactively-by-user" as const };
  };
}
