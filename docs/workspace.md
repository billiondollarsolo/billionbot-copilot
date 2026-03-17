# billionbot/workspace/

The `billionbot/workspace/` directory is a shared, writable space between you, the AI, and your host filesystem.

## Automatic awareness

**The AI always knows what's in the workspace.** At the start of every turn, the workspace file tree is injected into the prompt automatically — just like memory context. You don't need to tell the AI a file exists.

Example of what the AI sees before your message:

```
[Workspace]
plans/my-feature.md
research/competitor-notes.txt
scripts/migrate.sh
[End workspace]

[your message here]
```

This means:
- Drop a file in `workspace/` and ask "what's in my workspace?" — it will answer correctly
- Drop a research doc and ask "summarise my notes" — no need to point to the file
- Drop a plan file and ask "review my plan" — it knows where to look

The AI reads file **listings** automatically, but reads file **contents** on demand via `run_shell_command`. Ask it to read, summarise, or act on a file and it will.

## Purpose

When you ask billionbot to create files — plans, generated code, research notes, scripts — they land here by default. Unlike `skills/` (config), the workspace is for ephemeral and working files.

**Examples of what ends up here:**
- Implementation plans from `prd-to-plan` or `grill-me`
- Generated code snippets or scripts
- Browser-extracted content
- Notes and research summaries
- Draft documents

## Structure

No enforced structure. The AI creates subdirectories as needed. Common patterns:

```
workspace/
  plans/          ← implementation plans
  files/          ← generated or downloaded files
  scripts/        ← one-off scripts
  research/       ← notes, summaries, extracted content
```

## In Docker

`./billionbot/workspace` on the host is bind-mounted to `/billionbot/workspace` inside the container (as part of the single `./billionbot → /billionbot` mount, read-write).

```yaml
# docker-compose.yml
- type: bind
  source: ./billionbot
  target: /billionbot
```

The `run_shell_command` tool defaults its working directory to `/billionbot/workspace`, so shell commands the AI runs operate here unless you specify a different `cwd`.

## Locally (without Docker)

Set `WORKSPACE_DIR` in `.env` to any absolute path:

```
WORKSPACE_DIR=/Users/you/billionbot-workspace
```

Defaults to `BILLIONBOT_HOME/workspace` (i.e. `./billionbot/workspace`) if unset. `BILLIONBOT_HOME` defaults to `./billionbot` locally.

## Accessing files from the host

Since it's a bind mount, files are immediately visible on your host:

```bash
ls ./billionbot/workspace
cat ./billionbot/workspace/plans/my-feature.md
code ./billionbot/workspace   # open in VS Code
```

## Committing workspace files

`billionbot/workspace/` is gitignored — AI-generated files shouldn't be committed by default. Add specific subdirs or files to override:

```
billionbot/workspace/*
!billionbot/workspace/.gitkeep
!billionbot/workspace/README.md
```
