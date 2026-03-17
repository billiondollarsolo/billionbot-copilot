#!/usr/bin/env bash
# setup.sh — first-time setup for billionbot (native / non-Docker)
# Safe to re-run — all steps are idempotent.
set -euo pipefail

# ── Colours ───────────────────────────────────────────────────────────────────
RED='\033[0;31m'
YEL='\033[1;33m'
GRN='\033[0;32m'
BLD='\033[1m'
RST='\033[0m'

ok()   { echo -e "${GRN}✔${RST}  $*"; }
warn() { echo -e "${YEL}⚠${RST}  $*"; }
err()  { echo -e "${RED}✖${RST}  $*"; }
hdr()  { echo -e "\n${BLD}$*${RST}"; }

# ── Resolve project root (directory containing this script) ───────────────────
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo ""
echo -e "${BLD}╔══════════════════════════════════╗${RST}"
echo -e "${BLD}║        billionbot  setup         ║${RST}"
echo -e "${BLD}╚══════════════════════════════════╝${RST}"

# ── 1. Check Node.js ≥ 20 ────────────────────────────────────────────────────
hdr "Checking prerequisites…"

if ! command -v node &>/dev/null; then
  err "Node.js not found. Install Node.js 20+ from https://nodejs.org"
  exit 1
fi

NODE_VER=$(node --version | sed 's/v//')
NODE_MAJOR="${NODE_VER%%.*}"
if [[ "$NODE_MAJOR" -lt 20 ]]; then
  err "Node.js ${NODE_VER} found, but version 20+ is required."
  err "Install the latest LTS from https://nodejs.org"
  exit 1
fi
ok "Node.js v${NODE_VER}"

# ── 2. Check npm ──────────────────────────────────────────────────────────────
if ! command -v npm &>/dev/null; then
  err "npm not found. It should ship with Node.js — reinstall from https://nodejs.org"
  exit 1
fi
ok "npm $(npm --version)"

# ── 3. Check gh CLI (optional — can use GH_TOKEN instead) ────────────────────
if command -v gh &>/dev/null; then
  ok "gh CLI $(gh --version | head -1 | awk '{print $3}')"
else
  warn "gh CLI not found. Install from https://cli.github.com"
  warn "You can still authenticate by setting GH_TOKEN in your .env file."
fi

# ── 4. Check python3 (optional — only needed for Python MCP servers) ──────────
if command -v python3 &>/dev/null; then
  ok "python3 $(python3 --version | awk '{print $2}')"
else
  warn "python3 not found. Only required if you use Python-based MCP servers."
fi

# ── 5. Install Node dependencies ──────────────────────────────────────────────
hdr "Installing Node dependencies…"
npm install
ok "npm install complete"

# ── 6. Create .env from example ───────────────────────────────────────────────
hdr "Configuring environment…"
if [[ -f ".env" ]]; then
  ok ".env already exists — skipping"
else
  cp .env.example .env
  ok "Created .env from .env.example"
  warn "Open .env and fill in at minimum:"
  warn "  TELEGRAM_BOT_TOKEN     — from @BotFather"
  warn "  TELEGRAM_ALLOWED_USER_ID — your Telegram user ID"
  warn "  GH_TOKEN               — GitHub PAT with Copilot access"
fi

# ── 7. Create workspace directory ────────────────────────────────────────────
hdr "Setting up directories…"
mkdir -p billionbot/workspace
ok "billionbot/workspace/ ready"

# ── 8. Next steps ─────────────────────────────────────────────────────────────
echo ""
echo -e "${BLD}════════════════════════════════════${RST}"
echo -e "${BLD}  Setup complete — next steps:${RST}"
echo -e "${BLD}════════════════════════════════════${RST}"
echo ""
echo -e "  ${BLD}1.${RST} Fill in your credentials:"
echo -e "       ${YEL}nano .env${RST}   (or your favourite editor)"
echo ""
echo -e "  ${BLD}2.${RST} Authenticate the gh CLI (if not using GH_TOKEN):"
echo -e "       ${YEL}gh auth login${RST}"
echo ""
echo -e "  ${BLD}3.${RST} Start the bot:"
echo ""
echo -e "       ${GRN}Dev mode (auto-reloads on changes):${RST}"
echo -e "         npm run dev"
echo ""
echo -e "       ${GRN}Production (persistent daemon via pm2):${RST}"
echo -e "         npm run build"
echo -e "         npm install -g pm2"
echo -e "         pm2 start ecosystem.config.cjs"
echo -e "         pm2 save && pm2 startup"
echo ""
