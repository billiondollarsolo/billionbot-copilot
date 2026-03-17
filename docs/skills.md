# Skills

Skills are folders of instructions that billionbot loads and applies to your conversations. They teach the AI new workflows — anything from shipping code to running a retrospective to writing a PRD.

## How skills are discovered

One directory is scanned at startup and on `/reset`:

| Directory | Source | Editable? |
|-----------|--------|-----------|
| `billionbot/skills/` | Bundled + user custom skills | Live — loaded on next `/reset` |

In Docker, `billionbot/skills/` is part of the single `./billionbot` bind mount. Add custom skills there and use `/reset` to reload.

## SKILL.md format

Every skill is a directory containing a `SKILL.md` file with YAML frontmatter:

```markdown
---
name: my-skill
description: What this skill does and when the AI should use it.
---

Instructions for the AI go here. Be specific and actionable.
```

The `description` field drives automatic skill selection — the AI reads it to decide when the skill is relevant.

---

## Bundled skills

### `bdstack`
**Browser automation via Playwright.**

Describes the 8 built-in browser tools (`browser_navigate`, `browser_snapshot`, `browser_click`, `browser_fill`, `browser_screenshot`, `browser_eval`, `browser_text`, `browser_close`). The AI loads this skill automatically when you ask it to browse a URL, test a UI, or interact with a web page.

No extra setup required — Chromium is bundled in the Docker image.

---

### `design-an-interface`
**Generate multiple interface designs in parallel.**

Launches sub-agents to produce radically different designs for a UI module, then synthesises the best approach. Based on the "Design It Twice" principle — don't commit to the first idea.

**Triggers:** "design a UI for...", "what are different ways to build...", "give me interface options for..."

---

### `document-release`
**Post-ship documentation update.**

After shipping, reads all project docs, cross-references the diff, and updates `README`, `ARCHITECTURE`, `CONTRIBUTING`, and `CHANGELOG` to match what actually shipped.

**Triggers:** "update the docs", "document what we just shipped", "post-release docs"

---

### `edit-article`
**Edit and improve any written document.**

Restructures sections for logical flow, tightens prose, improves clarity. Treats the document as a directed acyclic graph to ensure dependencies between sections are preserved.

**Triggers:** "edit this", "improve my README", "review and polish this article"

---

### `grill-me`
**Relentless pre-build interrogation.**

Interviews you about a plan until every branch of the decision tree is resolved and assumptions are validated. Forces clarity before you write a line of code.

**Triggers:** "stress-test my plan", "grill me on this", "what am I missing", "challenge my design"

---

### `improve-codebase-architecture`
**Find shallow modules and propose deep-module refactors.**

Explores the codebase organically using parallel sub-agents, surfaces architectural friction, identifies shallow/leaky abstractions, and proposes refactors as GitHub issue RFCs following John Ousterhout's deep module principles.

**Triggers:** "review the architecture", "find architectural issues", "improve code structure"

---

### `plan-ceo-review`
**CEO/founder-mode plan review.**

Challenges the plan's premises, looks for scope expansion opportunities, and forces 10-star product thinking. Three modes: quick gut-check, full review, or pivot brainstorm.

**Triggers:** "CEO review", "is this the right problem", "think bigger", "10-star version"

---

### `plan-eng-review`
**Eng manager-mode plan review.**

Locks in the execution plan — architecture decisions, data flow diagrams, edge cases, test coverage strategy, performance considerations. Walks through each component methodically.

**Triggers:** "eng review", "review the technical plan", "what are the edge cases", "architecture review"

---

### `prd-to-issues`
**Convert a PRD into GitHub issues.**

Breaks a Product Requirements Document into independently-grabbable GitHub issues with HITL (human-in-the-loop) vs AFK (autonomous) classification, acceptance criteria, and dependency ordering.

**Triggers:** "create issues from this PRD", "break this into GitHub issues", "generate sprint backlog"

---

### `prd-to-plan`
**Convert a PRD into a phased implementation plan.**

Produces a tracer-bullet implementation plan saved as `./plans/<feature>.md`. Each phase is a thin vertical slice delivering end-to-end value.

**Triggers:** "turn this PRD into a plan", "create a phased plan", "implementation plan for this feature"

---

### `qa-fix`
**Systematic QA + bug fixes.**

Tests a web app via browser automation, finds bugs, fixes source code, commits atomically, and re-verifies. Produces a before/after health score.

**Triggers:** "QA this", "find and fix bugs", "test the app and fix issues"

---

### `qa-only`
**QA report only — no fixes.**

Same systematic testing as `qa-fix` but produces a structured report with health score, screenshots, and repro steps without touching the code.

**Triggers:** "QA report", "test the app and report issues", "what's broken"

---

### `request-refactor-plan`
**Interview-driven refactor RFC.**

Interviews you about the refactor, explores the codebase to verify your assertions, then produces a detailed RFC with tiny commits where each step leaves the codebase working.

**Triggers:** "plan a refactor", "create a refactoring RFC", "how should I refactor this"

---

### `retro`
**Weekly engineering retrospective.**

Analyses commit history, work patterns, and code quality metrics. Produces per-person highlights, wins, and improvement areas. Tracks trends across retrospectives.

**Triggers:** "weekly retro", "retrospective", "how did this sprint go"

---

### `review`
**Pre-landing PR review.**

Reviews the diff against the base branch for SQL safety, LLM trust boundary violations, conditional side effects, missing error handling, and other structural issues.

**Triggers:** "review this PR", "pre-landing review", "check this diff"

---

### `ship`
**Full ship workflow.**

Detects and merges the base branch, runs tests, bumps `VERSION`, auto-generates `CHANGELOG` entry, creates bisectable commits, pushes, and opens a PR.

**Triggers:** "ship this", "deploy", "create a PR", "bump version and push"

---

### `tdd`
**Test-driven development.**

Enforces red-green-refactor loop with vertical slices (tracer bullets). Bans horizontal slicing, tests behaviour through public interfaces only.

**Triggers:** "TDD this", "write tests first", "red-green-refactor"

---

### `triage-issue`
**Investigate a bug and create a GitHub issue.**

Explores the codebase to find root cause, then creates a GitHub issue with a TDD-based fix plan. Falls back to formatted text output if `gh` is unavailable.

**Triggers:** "triage this bug", "create an issue for this", "find the root cause"

---

### `write-a-prd`
**Full product requirements document.**

Conducts a structured user interview, explores the codebase, designs major modules, then produces a full PRD as a GitHub issue (or formatted text).

**Triggers:** "write a PRD", "spec this feature", "create product requirements"

---

### `write-a-skill`
**Create a new billionbot skill.**

Guides you through creating a new skill with proper format, progressive disclosure, and routing triggers. Saves to `billionbot/skills/` automatically.

**Triggers:** "create a skill", "save a skill called...", "teach the bot how to..."

---

## Creating custom skills

### Option 1 — Ask the AI
> "Save a skill called code-review that does X"

The `learn_skill` tool creates `billionbot/skills/code-review/SKILL.md` automatically.

### Option 2 — Manually

```bash
mkdir -p billionbot/skills/my-skill
cat > billionbot/skills/my-skill/SKILL.md << 'EOF'
---
name: my-skill
description: What this skill does and when to use it.
---

Instructions for the AI here...
EOF
```

Use `/skills` to verify it loaded. Use `/reset` to reload all skills.

### Option 3 — In Docker

Skills live in `billionbot/skills/` on the host (part of the single `./billionbot` bind mount). Create the file there and use `/reset` in Telegram to reload.

---

## Community skills

Browse and share skills at [github/awesome-copilot](https://github.com/github/awesome-copilot).
