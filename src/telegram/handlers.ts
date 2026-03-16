import type { Bot } from "grammy";
import { InlineKeyboard } from "grammy";
import type { CopilotManager } from "../copilot/manager.js";
import type { SkillMeta } from "../copilot/agents.js";
import { loadConfig, updateModel } from "../config.js";
import { streamToTelegram } from "./streaming.js";
import { getMemorySummary, getTokenStats, getConversationStats, getMemoryStats } from "../store/db.js";

const HELP_TEXT = `🤖 *Personal AI Assistant*

*Commands:*
/help — Show this help message
/reset — Start a fresh conversation \\(clears history\\)
/agent — List agents and switch between them
/skills — List loaded skills \\(or /skills \\<name\\> for detail\\)
/tools — List available custom tools
/mcp — List configured MCP servers
/model \\<name\\> — Switch model \\(takes effect on next /reset\\)
/memory — View stored memories
/usage — Token usage and conversation stats
/cancel — Cancel the current in\\-progress request

*Any other message* is sent to the AI assistant\\.`.trim();

export function setupHandlers(bot: Bot, manager: CopilotManager): void {
  bot.command("help", async (ctx) => {
    await ctx.reply(HELP_TEXT, { parse_mode: "MarkdownV2" });
  });

  bot.command("reset", async (ctx) => {
    const msg = await ctx.reply("🔄 Resetting session…");
    try {
      await manager.reset();
      await ctx.api.editMessageText(
        msg.chat.id,
        msg.message_id,
        "✅ Session reset. Fresh conversation started."
      );
    } catch (err) {
      await ctx.api.editMessageText(
        msg.chat.id,
        msg.message_id,
        `❌ Reset failed: ${err}`
      );
    }
  });

  bot.command("skills", async (ctx) => {
    const skills = manager.listSkills();
    if (skills.length === 0) {
      await ctx.reply("No skills found in the skills/ directory.");
      return;
    }

    const arg = ctx.match?.trim();

    if (arg) {
      // /skills <name> — show full detail for one skill
      const skill = skills.find((s) => s.name === arg);
      if (!skill) {
        const names = skills.map((s) => `\`${s.name}\``).join(", ");
        await ctx.reply(`❌ Skill \`${arg}\` not found.\n\nAvailable: ${names}`, {
          parse_mode: "Markdown",
        });
        return;
      }
      const sourceLabel = skill.source === "bundled" ? "📦 bundled" : skill.source === "local" ? "🏠 local" : "🌐 global";
      await ctx.reply(
        `📚 *${skill.name}* (${sourceLabel})\n\n${skill.description}`,
        { parse_mode: "Markdown" }
      );
      return;
    }

    // /skills — list all with first sentence of description
    const firstSentence = (desc: string): string => {
      const flat = desc.replace(/\n/g, " ").trim();
      const dot = flat.indexOf(". ");
      const summary = dot !== -1 ? flat.slice(0, dot + 1) : flat;
      return summary.length > 100 ? summary.slice(0, 97) + "…" : summary;
    };

    const sourceIcon = (s: SkillMeta) =>
      s.source === "bundled" ? "" : s.source === "local" ? " 🏠" : " 🌐";

    const list = skills
      .map((s) => `• \`${s.name}\`${sourceIcon(s)} — ${firstSentence(s.description)}`)
      .join("\n");

    await ctx.reply(`📚 *Skills* (${skills.length}):\n\n${list}\n\n_Tip: /skills <name> for full description_`, {
      parse_mode: "Markdown",
    });
  });

  bot.command("tools", async (ctx) => {
    const tools = manager.getTools();
    if (tools.length === 0) {
      await ctx.reply("No custom tools registered.");
      return;
    }
    const list = tools.map((t) => `• \`${t}\``).join("\n");
    await ctx.reply(`🔧 *Custom tools:*\n${list}`, {
      parse_mode: "Markdown",
    });
  });

  bot.command("mcp", async (ctx) => {
    const servers = manager.getMcpServers();
    if (servers.length === 0) {
      await ctx.reply(
        "No MCP servers configured. Edit `mcp-servers.json` to add some.",
        { parse_mode: "Markdown" }
      );
      return;
    }
    const list = servers.map((s) => `• \`${s}\``).join("\n");
    await ctx.reply(`🔌 *MCP servers:*\n${list}`, {
      parse_mode: "Markdown",
    });
  });

  bot.command("agent", async (ctx) => {
    const args = ctx.match?.trim();

    if (args) {
      // /agent <name> — direct switch
      const target = args === "default" ? null : args;
      try {
        if (target === null) {
          await manager.deselectAgent();
          await ctx.reply("✅ Switched to built-in Copilot agent.");
        } else {
          await manager.switchAgent(target);
          const agents = manager.listAgents();
          const meta = agents.find((a) => a.name === target);
          await ctx.reply(
            `✅ Switched to *${meta?.displayName ?? target}*`,
            { parse_mode: "Markdown" }
          );
        }
      } catch (err) {
        await ctx.reply(`❌ ${err}`);
      }
      return;
    }

    // /agent — show current + inline keyboard
    const agents = manager.listAgents();
    const current = await manager.getCurrentAgent();

    const currentLabel = current
      ? (agents.find((a) => a.name === current)?.displayName ?? current)
      : "Copilot (built-in)";

    let text = `🤖 *Active agent:* ${currentLabel}\n\n`;
    if (agents.length === 0) {
      text += "_No custom agents found in agents/ directory._";
      await ctx.reply(text, { parse_mode: "Markdown" });
      return;
    }

    text += "*Available agents:*";

    const kb = new InlineKeyboard();
    for (const agent of agents) {
      const active = agent.name === current;
      const label = `${active ? "✅ " : ""}${agent.displayName}${agent.description ? ` — ${agent.description}` : ""}`;
      kb.text(label, `agent:select:${agent.name}`).row();
    }
    // Always offer a way back to built-in Copilot
    kb.text(current === null ? "✅ Copilot (built-in)" : "Copilot (built-in)", "agent:deselect");

    await ctx.reply(text, { parse_mode: "Markdown", reply_markup: kb });
  });

  // Inline keyboard callbacks for agent switching
  bot.on("callback_query:data", async (ctx) => {
    const data = ctx.callbackQuery.data;
    if (!data.startsWith("agent:")) return;

    await ctx.answerCallbackQuery();

    try {
      if (data === "agent:deselect") {
        await manager.deselectAgent();
        await ctx.editMessageText("✅ Switched to built-in Copilot agent.");
      } else if (data.startsWith("agent:select:")) {
        const name = data.slice("agent:select:".length);
        await manager.switchAgent(name);
        const agents = manager.listAgents();
        const meta = agents.find((a) => a.name === name);
        await ctx.editMessageText(
          `✅ Switched to *${meta?.displayName ?? name}*`,
          { parse_mode: "Markdown" }
        );
      }
    } catch (err) {
      await ctx.editMessageText(`❌ ${err}`);
    }
  });

  bot.command("model", async (ctx) => {
    const args = ctx.match?.trim();
    if (!args) {
      const config = loadConfig();
      await ctx.reply(
        `Current model: \`${config.copilotModel}\`\nUse \`/model <name>\` to change it (takes effect after \`/reset\`).`,
        { parse_mode: "Markdown" }
      );
      return;
    }
    updateModel(args);
    await ctx.reply(
      `✅ Model set to \`${args}\`. Use \`/reset\` to apply.`,
      { parse_mode: "Markdown" }
    );
  });

  bot.command("memory", async (ctx) => {
    const summary = getMemorySummary();
    if (!summary) {
      await ctx.reply("No memories stored yet\\. The assistant will remember things as you chat\\.", {
        parse_mode: "MarkdownV2",
      });
      return;
    }
    // summary uses **bold** markdown — convert it
    const { toTelegramMarkdown } = await import("./formatter.js");
    const formatted = toTelegramMarkdown(summary);
    await ctx.reply(`🧠 *Stored Memories:*\n\n${formatted}`, {
      parse_mode: "MarkdownV2",
    });
  });

  bot.command("usage", async (ctx) => {
    const sessionTokens = manager.getSessionTokens();
    const allTime = getTokenStats();
    const convStats = getConversationStats();
    const memStats = getMemoryStats();
    const skills = manager.listSkills();
    const tools = manager.getTools();
    const route = manager.getLastRouteResult();
    const model = manager.getCurrentModel();

    const fmt = (n: number) => n.toLocaleString("en-US");

    const modelLine = model
      ? `🤖 *Model:* \`${model}\`` + (route ? ` (${route.routerMode === "auto" ? `auto · ${route.tier ?? "override"}` : "manual"})` : "")
      : "🤖 *Model:* _not set_";

    const sessionTotal = sessionTokens.input + sessionTokens.output;
    const sessionBlock = sessionTotal > 0
      ? `🪙 *Tokens — this session*\n  Input:   ${fmt(sessionTokens.input)}\n  Output:  ${fmt(sessionTokens.output)}\n  Total:   ${fmt(sessionTotal)}`
      : `🪙 *Tokens — this session*\n  _No turns yet_`;

    const allTimeTotal = allTime.allTimeInput + allTime.allTimeOutput;
    const allTimeBlock = allTimeTotal > 0
      ? `🪙 *Tokens — all time*\n  Input:   ${fmt(allTime.allTimeInput)}\n  Output:  ${fmt(allTime.allTimeOutput)}`
      : `🪙 *Tokens — all time*\n  _No data yet_`;

    const convBlock = `💬 *Conversations*\n  Today:     ${convStats.today} messages\n  This week: ${convStats.week} messages\n  Total log: ${convStats.total} messages _(last 200 retained)_`;

    const memParts = Object.entries(memStats.byCategory)
      .map(([cat, n]) => `${cat}: ${n}`)
      .join(" · ");
    const memBlock = `🧠 *Memory:* ${memStats.total} item${memStats.total !== 1 ? "s" : ""}` +
      (memParts ? ` (${memParts})` : "");

    const bundled = skills.filter((s) => s.source === "bundled").length;
    const local = skills.filter((s) => s.source === "local").length;
    const global = skills.filter((s) => s.source === "global").length;
    const skillParts = [
      bundled > 0 && `${bundled} bundled`,
      local > 0 && `${local} local`,
      global > 0 && `${global} global`,
    ].filter(Boolean).join(" · ");
    const skillBlock = `📚 *Skills:* ${skills.length} loaded${skillParts ? ` (${skillParts})` : ""}`;

    const toolBlock = `🔧 *Tools:* ${tools.length} registered`;

    const text = [modelLine, "", sessionBlock, "", allTimeBlock, "", convBlock, "", memBlock, skillBlock, toolBlock].join("\n");

    await ctx.reply(text, { parse_mode: "Markdown" });
  });

  bot.command("cancel", async (ctx) => {
    try {
      manager.cancel();
      await ctx.reply("✅ Request cancelled\\.", { parse_mode: "MarkdownV2" });
    } catch {
      await ctx.reply("Nothing to cancel\\.", { parse_mode: "MarkdownV2" });
    }
  });

  // All other text messages → stream to Copilot
  bot.on("message:text", async (ctx) => {
    const prompt = ctx.message.text.trim();
    if (!prompt) return;
    try {
      await streamToTelegram(ctx, manager, prompt);
    } catch (err) {
      await ctx.reply(`❌ Error: ${err}`);
    }
  });
}
