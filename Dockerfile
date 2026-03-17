# ── Stage 1: deps ────────────────────────────────────────────────────────────
# Use Debian (bookworm) — Playwright's Chromium requires glibc; Alpine won't work.
FROM node:20-bookworm AS deps

WORKDIR /app

# System packages:
#   - curl, gpg, apt-transport-https: for adding gh CLI apt repo
#   - gh CLI: Copilot SDK spawns `gh` as a subprocess
#   - python3: for MCP servers and general scripting
#   - build tools: required to compile better-sqlite3 native module
#   - Playwright system libs: required for Chromium headless browser
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    gpg \
    apt-transport-https \
    python3 \
    python3-pip \
    python3-venv \
    build-essential \
    # Playwright / Chromium system dependencies
    libnspr4 \
    libnss3 \
    libatk1.0-0 \
    libatk-bridge2.0-0 \
    libcups2 \
    libdbus-1-3 \
    libdrm2 \
    libxkbcommon0 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libxrandr2 \
    libgbm1 \
    libasound2 \
    libatspi2.0-0 \
    libx11-xcb1 \
    libxcb-dri3-0 \
    libxshmfence1 \
    libgtk-3-0 \
    fonts-liberation \
    ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# Install GitHub CLI (gh) from official apt repo
RUN curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg \
      | gpg --dearmor -o /usr/share/keyrings/githubcli-archive-keyring.gpg && \
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/githubcli-archive-keyring.gpg] \
      https://cli.github.com/packages stable main" \
      > /etc/apt/sources.list.d/github-cli.list && \
    apt-get update && \
    apt-get install -y --no-install-recommends gh && \
    rm -rf /var/lib/apt/lists/*

# Install Node dependencies (compiles better-sqlite3 native module here)
COPY package*.json ./
RUN npm ci

# Download Playwright's Chromium browser binary
RUN npx playwright install chromium


# ── Stage 2: build ────────────────────────────────────────────────────────────
FROM deps AS build

COPY . .
RUN npm run build


# ── Stage 3: production ───────────────────────────────────────────────────────
FROM node:20-bookworm-slim AS production

WORKDIR /app

# Re-install system libs needed at runtime (slim base strips many)
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    gpg \
    apt-transport-https \
    python3 \
    python3-pip \
    python3-venv \
    # Playwright runtime libs
    libnspr4 \
    libnss3 \
    libatk1.0-0 \
    libatk-bridge2.0-0 \
    libcups2 \
    libdbus-1-3 \
    libdrm2 \
    libxkbcommon0 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libxrandr2 \
    libgbm1 \
    libasound2 \
    libatspi2.0-0 \
    libx11-xcb1 \
    libxcb-dri3-0 \
    libxshmfence1 \
    libgtk-3-0 \
    fonts-liberation \
    ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# Install gh CLI in production stage
RUN curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg \
      | gpg --dearmor -o /usr/share/keyrings/githubcli-archive-keyring.gpg && \
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/githubcli-archive-keyring.gpg] \
      https://cli.github.com/packages stable main" \
      > /etc/apt/sources.list.d/github-cli.list && \
    apt-get update && \
    apt-get install -y --no-install-recommends gh && \
    rm -rf /var/lib/apt/lists/*

# Copy compiled output and production node_modules from build stage
COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json

# Copy Playwright browser binary from build stage
COPY --from=build /root/.cache/ms-playwright /root/.cache/ms-playwright

# Copy bundled assets (agents, skills, mcp config template)
# These are overridden by bind mounts in docker-compose for live editing.
COPY --from=build /app/agents ./agents
COPY --from=build /app/skills ./skills
COPY --from=build /app/mcp-servers.json ./mcp-servers.json

# ~/.bds/ is created at runtime by db.ts if not present.
# In production it is bind-mounted from ./data on the host.

CMD ["npm", "start"]
