# Troubleshooting

## Authentication issues

### "Failed to start Copilot CLI. Is 'gh' installed and authenticated?"

**Cause:** `GH_TOKEN` is not set and `gh auth` is not configured.

**Fix (recommended):** Set `GH_TOKEN` in `.env` with a GitHub PAT that has `read:user` and `copilot` scopes. [Generate here](https://github.com/settings/tokens).

**Fix (alternative):** Run `gh auth login` on the host and ensure `gh auth status` shows authenticated.

---

### "GH_TOKEN scopes insufficient"

**Cause:** Your PAT is missing required scopes.

**Fix:** Regenerate the token at https://github.com/settings/tokens with these scopes:
- `read:user`
- `copilot`

---

### Bot starts but every message returns an error

**Likely cause:** The Copilot session failed to start silently.

**Fix:** Check logs for the real error:
```bash
docker compose logs -f
# or locally:
npm run dev
```

Look for lines starting with `[copilot]` or `[router]`.

---

## Telegram issues

### "Bot not responding"

1. Check that `TELEGRAM_ALLOWED_USER_ID` matches your actual Telegram user ID — the bot silently ignores messages from other users
2. Confirm the bot is running: `docker compose ps` or check the terminal
3. Confirm the bot token is correct: send `/start` and check for a response

---

### "Your Telegram user ID"

Message [@userinfobot](https://t.me/userinfobot) on Telegram — it replies with your numeric user ID.

---

## Browser / Playwright issues

### "Browser tools fail with missing library errors"

**Cause:** Playwright's Chromium requires system libraries that aren't present on the host.

**Fix (local):** Install them:
```bash
sudo apt-get install -y libnspr4 libnss3 libatk1.0-0t64 libdbus-1-3 libatspi2.0-0t64 \
  libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libxkbcommon0 libasound2t64
```

**Fix (Docker):** Already handled — the Dockerfile installs all required libs. If it fails inside Docker, rebuild: `docker compose up -d --build`.

---

### "Chromium binary not found"

**Fix (local):**
```bash
npx playwright install chromium
```

**Fix (Docker):** Rebuild the image — Chromium is downloaded during the `deps` build stage.

---

## Docker issues

### "bind mount error" / "./billionbot: no such file or directory"

**Cause:** The bind mount directory doesn't exist on the host before `docker compose up`.

**Fix:**
```bash
mkdir -p ./billionbot/workspace
docker compose up -d
```

---

### "Permission denied" on `./billionbot/`

**Cause:** The container runs as root, but the host directory was created as another user.

**Fix:**
```bash
sudo chown -R $(id -u):$(id -g) ./billionbot
```

---

### Changes to billionbot/agents, skills, or mcp-servers.json not taking effect

**Cause:** Changes to bind-mounted config files need a session reload.

**Fix:** Send `/reset` in Telegram, or restart the container:
```bash
docker compose restart
```
No rebuild needed.

---

### Container restarts in a loop

**Fix:** Check logs immediately after startup:
```bash
docker compose logs --tail=50
```

Common causes:
- Missing required env vars (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_ALLOWED_USER_ID`)
- `gh` auth failure (set `GH_TOKEN`)
- `./billionbot/` directory doesn't exist (create it before starting)

---

## Memory / SQLite issues

### "database is locked"

**Cause:** Rare; occurs if the process was killed mid-write.

**Fix:** Delete the WAL files (safe to do when the bot is stopped):
```bash
docker compose down
rm -f ./billionbot/db.sqlite-wal ./billionbot/db.sqlite-shm
docker compose up -d
```

---

### How to inspect the SQLite database

```bash
sqlite3 ./billionbot/db.sqlite

# View memories
SELECT * FROM memories ORDER BY created_at DESC;

# View recent conversation
SELECT role, content, ts FROM conversation_log ORDER BY ts DESC LIMIT 20;

# View token usage by model
SELECT model, SUM(input_tokens), SUM(output_tokens) FROM token_usage GROUP BY model;
```

---

## Build issues

### TypeScript errors after pulling changes

```bash
npm install   # picks up any new dependencies
npm run build
```

---

### "Cannot find module" with .js extension errors

**Cause:** ESM module resolution requires `.js` extensions on imports (even for `.ts` files).

**Fix:** Ensure all local imports in `src/` end with `.js` — e.g. `import { foo } from "./bar.js"`.
