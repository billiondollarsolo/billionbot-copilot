---
name: write-a-skill
version: 1.0.0
description: |
  Create new agent skills with proper structure, progressive disclosure, and bundled
  resources. Follows the bds-copilot-claw skill format with name, version, description
  (including "Use when..." triggers), and allowed-tools. Use when user wants to create,
  write, or build a new skill.
allowed-tools:
  - Read
  - Write
  - Bash
  - AskUserQuestion
---

# Writing Skills

## Process

1. **Gather requirements** - ask user about:
   - What task/domain does the skill cover?
   - What specific use cases should it handle?
   - Does it need executable scripts or reference files?
   - Any companion materials to include?

2. **Draft the skill** - create:
   - `skills/<name>/SKILL.md` with concise instructions
   - Additional reference files if content exceeds 100 lines
   - Utility scripts if deterministic operations needed

3. **Review with user** - present draft and ask:
   - Does this cover your use cases?
   - Anything missing or unclear?
   - Should any section be more/less detailed?

## Skill Directory Structure

```
skills/skill-name/
├── SKILL.md           # Main instructions (required)
├── REFERENCE.md       # Detailed docs (if needed)
├── EXAMPLES.md        # Usage examples (if needed)
└── scripts/           # Utility scripts (if needed)
    └── helper.js
```

Skills live in one of three directories:
- `skills/` — bundled (shipped with the bot)
- `~/.bds/skills/` — personal (created via `learn_skill` tool)
- `~/.agents/skills/` — global (shared across agents)

## SKILL.md Template (our format)

```md
---
name: skill-name
version: 1.0.0
description: |
  Brief description of capability. Use when [specific triggers].
allowed-tools:
  - Bash
  - Read
  - Edit
---

# Skill Name

## Quick start

[Minimal working example]

## Workflows

[Step-by-step processes with checklists for complex tasks]

## Advanced features

[Link to separate files: See [REFERENCE.md](REFERENCE.md)]
```

## Description Requirements

The description is **the main routing signal** — the AI reads all skill descriptions and picks the relevant skill based on the user's request.

**Required format**:
- Max 1024 chars
- First sentence: what it does
- Final sentence: `"Use when [specific triggers, keywords, phrases]"`

**Good example**:
```
Extract text and tables from PDF files, fill forms, merge documents.
Use when working with PDF files or when user mentions PDFs, forms, or document extraction.
```

**Bad example**:
```
Helps with documents.
```

## allowed-tools

Always specify the `allowed-tools` whitelist. Use only what the skill needs:

| Tool | Use for |
|------|---------|
| `Bash` | Running commands, git, gh CLI |
| `Read` | Reading files |
| `Edit` | Editing existing files |
| `Write` | Creating new files |
| `Grep` | Searching code |
| `Glob` | Finding files by pattern |
| `AskUserQuestion` | Interactive clarification |

## When to Add Reference Files

Split into separate files when:
- SKILL.md exceeds 100 lines
- Content has distinct domains (e.g., mocking vs. test design)
- Advanced features are rarely needed (progressive disclosure)

## Review Checklist

After drafting, verify:

- [ ] Description includes "Use when..." trigger
- [ ] `allowed-tools` whitelist is set
- [ ] SKILL.md under 100 lines (or split into reference files)
- [ ] No time-sensitive info
- [ ] Concrete examples included
- [ ] `version` field is set
