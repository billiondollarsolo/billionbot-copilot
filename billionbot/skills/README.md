# Skills

This directory holds agent skills loaded for every Copilot session. Drop a new skill folder here alongside the shipped defaults — the bot will pick it up on the next `/reset`.

Each skill is a subdirectory containing a `SKILL.md` file with YAML frontmatter. The Copilot model auto-selects relevant skills based on your message.

## Format

```
billionbot/skills/
  my-skill/
    SKILL.md
    optional-script.sh
```

## SKILL.md format

```markdown
---
name: my-skill
description: What this skill does and when Copilot should use it.
---

Instructions for Copilot here...
```

## Bundled: Workflow Skills

These are billionbot built-in skills that work with standard Bash/git/gh — no extra setup.

| Skill | What it does |
|-------|-------------|
| `review` | Pre-landing PR review: SQL safety, race conditions, LLM trust |
| `ship` | Ship workflow: merge, test, bump VERSION, CHANGELOG, push PR |
| `retro` | Sprint retrospective from git history |
| `plan-eng-review` | Engineering review of a technical plan |
| `plan-ceo-review` | CEO-level review of a plan or proposal |
| `document-release` | Update CHANGELOG/README/ARCHITECTURE for a release |
| `qa-fix` | Systematic QA via browser + fix and commit atomically |
| `qa-only` | QA testing only, no auto-fixing |

## Bundled: Browser Skill (`bdstack`)

The `bdstack` skill describes the built-in headless browser tools (`browser_navigate`, `browser_snapshot`, etc.). These tools are native Playwright-based custom tools — **no binary needed**.

Just run `npm install` and the bot can browse the web.

> **Note:** Headless Chromium requires system libraries. In a fresh container, install them with:
> ```bash
> sudo apt-get install -y libnspr4 libnss3 libatk1.0-0t64 libdbus-1-3 \
>   libatspi2.0-0t64 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 \
>   libgbm1 libxkbcommon0 libasound2t64
> ```
> Then run: `npx playwright install chromium`

---

## Adding your own skills

Create a new subdirectory with a `SKILL.md`:

```bash
mkdir billionbot/skills/my-skill
cat > billionbot/skills/my-skill/SKILL.md << 'EOF'
---
name: my-skill
description: What this skill does and when it should be used.
---

Your instructions here...
EOF
```

Use `/reset` in Telegram to reload skills (no restart needed).

---

## Resources

- [Creating agent skills for GitHub Copilot CLI](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/create-skills)
- [Community skills](https://github.com/github/awesome-copilot)
