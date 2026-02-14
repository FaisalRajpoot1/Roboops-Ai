#!/usr/bin/env bash
# =============================================================================
# RoboOps AI — Build Script
# =============================================================================
# Usage:  bash deployment/build.sh
#
# Installs all dependencies and produces production-ready artifacts:
#   - frontend/dist/   (Vite bundle)
#   - backend/dist/    (Compiled TypeScript)
# =============================================================================

set -euo pipefail

# ---- Colors -----------------------------------------------------------------
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log()  { echo -e "${GREEN}[BUILD]${NC} $*"; }
err()  { echo -e "${RED}[BUILD]${NC} $*" >&2; }

# ---- Resolve project root ----------------------------------------------------
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "${SCRIPT_DIR}")"

log "Project root: ${PROJECT_ROOT}"
cd "${PROJECT_ROOT}"

# ---- Verify required tools ---------------------------------------------------
for cmd in node npm; do
  if ! command -v "${cmd}" &>/dev/null; then
    err "${cmd} is not installed. Please install Node.js >= 20 first."
    exit 1
  fi
done

NODE_VERSION=$(node -v | cut -d. -f1 | tr -d 'v')
if [[ "${NODE_VERSION}" -lt 20 ]]; then
  err "Node.js >= 20 is required (found $(node -v))."
  exit 1
fi

log "Using Node $(node -v) / npm $(npm -v)"

# ---- 1. Install root dependencies -------------------------------------------
log "Installing root dependencies..."
npm ci

# ---- 2. Install frontend dependencies ---------------------------------------
log "Installing frontend dependencies..."
cd "${PROJECT_ROOT}/frontend"
npm ci

# ---- 3. Install backend dependencies ----------------------------------------
log "Installing backend dependencies..."
cd "${PROJECT_ROOT}/backend"
npm ci

# ---- 4. Build frontend ------------------------------------------------------
log "Building frontend (Vite)..."
cd "${PROJECT_ROOT}/frontend"
npm run build

# ---- 5. Build backend -------------------------------------------------------
log "Building backend (TypeScript)..."
cd "${PROJECT_ROOT}/backend"
npx tsc

# ---- Done! -------------------------------------------------------------------
echo ""
echo -e "${GREEN}=============================================================${NC}"
echo -e "${GREEN}  RoboOps AI — Build Successful!${NC}"
echo -e "${GREEN}=============================================================${NC}"
echo ""
echo -e "  Frontend bundle:  ${YELLOW}frontend/dist/${NC}"
echo -e "  Backend compiled: ${YELLOW}backend/dist/${NC}"
echo ""
echo -e "  To start in production:"
echo -e "    NODE_ENV=production PORT=3001 node backend/dist/server.js"
echo -e "${GREEN}=============================================================${NC}"
