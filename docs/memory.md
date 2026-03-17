# Memory System

billionbot proactively remembers things you tell it. Memory persists across sessions and is loaded into every conversation.

## Storage

All memories are stored in `billionbot/db.sqlite` (SQLite). In Docker, this maps to `./billionbot/db.sqlite` on the host.

## Categories

| Category | What gets stored |
|----------|-----------------|
| `preference` | How you like things done — code style, language, tone, formatting |
| `fact` | Facts about you or your setup — your timezone, OS, editor, tech stack |
| `project` | Active projects, goals, current tech stack, in-progress work |
| `person` | People you mention and relevant context |
| `routine` | Recurring workflows or habits — "I always deploy on Fridays" |

## How the AI uses memory

The AI **proactively stores memories** when you share relevant information. You don't need to say "remember this" — if you mention your preferred language, current project, or a person's role, it stores it automatically.

Memory is injected at the start of every conversation as a `[Memory context]` block, so the AI has it available without being asked.

### Automatic storage triggers

The AI calls `remember` when:
- You state a preference ("I prefer TypeScript strict mode")
- You share a fact about your setup ("I use Neovim")
- You mention an active project ("I'm building a SaaS for X")
- You reference a person ("My designer is called Ana")
- You describe a recurring pattern ("I usually deploy on Fridays")

### Automatic recall triggers

The AI calls `recall` when:
- You reference something it might have stored ("what do I prefer for...?")
- Context from a previous session would be relevant
- You ask "do you remember..."

## Telegram commands

### `/memory`
View everything the bot has stored about you, grouped by category:

```
🧠 Your Memory

preference (3)
  [42] prefer TypeScript strict mode
  [43] use short answers when possible
  [47] prefer pnpm over npm

fact (2)
  [55] timezone is UTC+1
  [61] using macOS with Homebrew

project (1)
  [68] building billionbot — personal Telegram AI assistant
```

### Via chat
- **Store:** "Remember that I prefer dark mode"
- **Recall:** "Do you remember my preferred editor?"
- **Forget:** "Forget that I use VSCode"

## Memory tools

```
remember(category, content)  → creates a new memory entry
recall(keyword?, category?)  → searches memories, returns matches with IDs
forget(id)                   → deletes a memory by its numeric ID
```

## Limits and pruning

There's no hard limit on memories. The memory store is separate from the conversation log and is not pruned automatically.

Conversation history is pruned to the last `LOG_MAX_TURNS` turns (default 200) on startup and every 50 inserts. Memories are unaffected by this pruning.

## Privacy

The SQLite database is created with `chmod 600` (owner-read-write only). In Docker, it lives in `./billionbot/` on the host — restrict that directory as needed.
