import { loadConfig } from "./config.js";
import { createBot } from "./telegram/bot.js";
import { setupHandlers } from "./telegram/handlers.js";
import { CopilotManager } from "./copilot/manager.js";
import { closeDb } from "./store/db.js";

process.on("unhandledRejection", (reason) => {
  console.error("[process] Unhandled rejection:", reason);
});
process.on("uncaughtException", (err) => {
  console.error("[process] Uncaught exception:", err);
});

async function main() {
  // Step 1: Load and validate config (throws on missing env vars)
  const config = loadConfig();
  console.log(
    `[main] Starting personal assistant for user ${config.allowedUserId}`
  );

  // Step 2: Create Grammy bot instance (NOT started yet — needed for sendMessage callback)
  const bot = createBot();

  // Step 3: Build the sendMessage callback using bot.api directly
  const sendMessage = async (text: string): Promise<void> => {
    await bot.api.sendMessage(config.allowedUserId, text);
  };

  // Step 4: Create and start CopilotManager (needs sendMessage for reminder tool)
  const manager = new CopilotManager(bot, sendMessage);
  await manager.start();
  console.log("[main] Copilot session ready");

  // Step 5: Wire all Telegram handlers
  setupHandlers(bot, manager);

  // Step 6: Graceful shutdown handler
  const shutdown = async (signal: string) => {
    console.log(`\n[main] Received ${signal}, shutting down…`);
    try {
      bot.stop();
    } catch {
      // ignore
    }
    await manager.stop();
    closeDb(); // flush and close SQLite before exit
    process.exit(0);
  };
  process.on("SIGINT", () => {
    shutdown("SIGINT").catch((err) => {
      console.error("[main] Shutdown error:", err);
      process.exit(1);
    });
  });
  process.on("SIGTERM", () => {
    shutdown("SIGTERM").catch((err) => {
      console.error("[main] Shutdown error:", err);
      process.exit(1);
    });
  });

  // Step 7: Start long-polling (blocks)
  console.log("[main] Bot started — waiting for messages");
  await bot.start({
    onStart: (info) =>
      console.log(`[main] @${info.username} is listening`),
  });
}

main().catch((err) => {
  console.error("[main] Fatal startup error:", err);
  process.exit(1);
});
