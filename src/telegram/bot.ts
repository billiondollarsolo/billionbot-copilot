import { Bot, Context } from "grammy";
import { loadConfig } from "../config.js";

export function createBot(): Bot {
  const config = loadConfig();
  const bot = new Bot(config.telegramBotToken);

  // Whitelist middleware — silently drop messages from non-allowed users
  bot.use(async (ctx: Context, next) => {
    const userId = ctx.from?.id;
    if (userId !== config.allowedUserId) return; // silent reject
    await next();
  });

  bot.catch((err) => {
    console.error("[bot] Unhandled error:", err.message ?? err);
  });

  return bot;
}
