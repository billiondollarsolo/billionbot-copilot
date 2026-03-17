---
name: retro
version: 2.0.0
description: |
  Weekly engineering retrospective. Analyzes commit history, work patterns,
  and code quality metrics with persistent history and trend tracking.
  Team-aware: breaks down per-person contributions with praise and growth areas.
  Use when user wants a retro, retrospective, weekly review, or mentions "what did
  we ship this week", "team retro", or "review our progress".
allowed-tools:
  - run_shell_command
---

# Retro

Analyzes git history and produces a structured retrospective report for the current week (or a specified period).

## Steps

### 1. Determine the time window

Default to the last 7 days. If the user specifies a different period (e.g. "last 2 weeks", "this month"), adjust accordingly.

### 2. Gather raw data

```bash
# All commits in the window
git log --since="7 days ago" --oneline --no-merges

# Per-author breakdown
git shortlog --since="7 days ago" -sn --no-merges

# Files most changed
git log --since="7 days ago" --name-only --pretty=format: | sort | uniq -c | sort -rn | head -20

# PRs merged (if gh is available)
gh pr list --state merged --search "merged:>$(date -d '7 days ago' +%Y-%m-%d)" 2>/dev/null || true
```

### 3. Analyse the data

For each contributor, look at:
- Volume: how many commits, how many files
- Nature: features, fixes, refactors, docs, chores
- Patterns: clustering (lots of work on one area), breadth (spread across codebase)

### 4. Write the retrospective

Output a structured report:

```
## 🔁 Retro — [date range]

### 📦 What shipped
[Bulleted list of notable commits/PRs grouped by theme, not just raw commit messages]

### 👥 Per-person highlights
**[Name]**: [2-3 sentences on what they did, what went well, any growth areas — constructive and specific]

### 📊 Stats
- Commits: X (Y authors)
- Files touched: Z
- Most active areas: [list top 3 paths]

### 🏆 Wins
[2-3 specific things that went well — reference actual commits or PRs]

### 🔧 Things to improve
[1-2 specific, actionable observations — things that would make next week better]

### 🔮 What's next
[Any open PRs, known upcoming work, or areas needing attention]
```

Keep praise genuine and specific (reference actual work). Keep growth areas constructive — focused on the work, not the person.
