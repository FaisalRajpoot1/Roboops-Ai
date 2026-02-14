#!/usr/bin/env bash
# =============================================================================
# RoboOps AI — Server Setup Script (Ubuntu / Debian)
# =============================================================================
# Usage:  sudo bash deployment/setup.sh
#
# This script will:
#   1. Install Node.js 20, npm, PM2, and Nginx
#   2. Clone the repo (or copy from current directory)
#   3. Install dependencies & build both frontend and backend
#   4. Configure Nginx as a reverse proxy
#   5. Start the backend via PM2
# =============================================================================

set -euo pipefail

# ---- Configuration ----------------------------------------------------------
APP_DIR="/var/www/roboops"
REPO_URL="${ROBOOPS_REPO_URL:-}"           # Set to git URL to clone, or leave empty to copy cwd
BRANCH="${ROBOOPS_BRANCH:-main}"
NGINX_CONF_NAME="roboops"
NODE_MAJOR=20
PM2_LOG_DIR="/var/log/pm2"

# ---- Colors -----------------------------------------------------------------
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

log()  { echo -e "${GREEN}[SETUP]${NC} $*"; }
warn() { echo -e "${YELLOW}[WARN]${NC}  $*"; }
err()  { echo -e "${RED}[ERROR]${NC} $*" >&2; }

# ---- Pre-flight checks ------------------------------------------------------
if [[ $EUID -ne 0 ]]; then
  err "This script must be run as root (use sudo)."
  exit 1
fi

log "Starting RoboOps AI server setup..."

# ---- 1. System Update -------------------------------------------------------
log "Updating system packages..."
apt-get update -y
apt-get upgrade -y

# ---- 2. Install Node.js 20 --------------------------------------------------
if ! command -v node &>/dev/null || [[ "$(node -v | cut -d. -f1 | tr -d 'v')" -lt "$NODE_MAJOR" ]]; then
  log "Installing Node.js ${NODE_MAJOR}.x..."
  apt-get install -y ca-certificates curl gnupg
  mkdir -p /etc/apt/keyrings
  curl -fsSL "https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key" \
    | gpg --dearmor -o /etc/apt/keyrings/nodesource.gpg
  echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_${NODE_MAJOR}.x nodistro main" \
    > /etc/apt/sources.list.d/nodesource.list
  apt-get update -y
  apt-get install -y nodejs
else
  log "Node.js $(node -v) is already installed."
fi

log "Node: $(node -v)  |  npm: $(npm -v)"

# ---- 3. Install PM2 ---------------------------------------------------------
if ! command -v pm2 &>/dev/null; then
  log "Installing PM2 globally..."
  npm install -g pm2
else
  log "PM2 $(pm2 -v) is already installed."
fi

# Install pm2-logrotate for automatic log rotation
pm2 install pm2-logrotate 2>/dev/null || true
pm2 set pm2-logrotate:max_size 50M 2>/dev/null || true
pm2 set pm2-logrotate:retain 14 2>/dev/null || true
pm2 set pm2-logrotate:compress true 2>/dev/null || true

# ---- 4. Install Nginx -------------------------------------------------------
if ! command -v nginx &>/dev/null; then
  log "Installing Nginx..."
  apt-get install -y nginx
else
  log "Nginx is already installed."
fi

# ---- 5. Prepare Application Directory ---------------------------------------
log "Preparing application directory at ${APP_DIR}..."
mkdir -p "${APP_DIR}"
mkdir -p "${PM2_LOG_DIR}"

if [[ -n "${REPO_URL}" ]]; then
  # Clone from git
  log "Cloning repository from ${REPO_URL} (branch: ${BRANCH})..."
  if [[ -d "${APP_DIR}/.git" ]]; then
    cd "${APP_DIR}"
    git fetch origin
    git checkout "${BRANCH}"
    git pull origin "${BRANCH}"
  else
    rm -rf "${APP_DIR:?}/"*
    git clone --branch "${BRANCH}" "${REPO_URL}" "${APP_DIR}"
  fi
else
  # Copy from current working directory (assumes script is run from repo root)
  SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  REPO_ROOT="$(dirname "${SCRIPT_DIR}")"
  log "Copying project files from ${REPO_ROOT} to ${APP_DIR}..."
  rsync -a --delete \
    --exclude 'node_modules' \
    --exclude '.git' \
    --exclude 'frontend/dist' \
    --exclude 'backend/dist' \
    "${REPO_ROOT}/" "${APP_DIR}/"
fi

# ---- 6. Install Dependencies ------------------------------------------------
cd "${APP_DIR}"
log "Installing root dependencies..."
npm ci --production=false

log "Installing frontend dependencies..."
cd "${APP_DIR}/frontend"
npm ci --production=false

log "Installing backend dependencies..."
cd "${APP_DIR}/backend"
npm ci --production=false

# ---- 7. Build ---------------------------------------------------------------
cd "${APP_DIR}"
log "Building frontend..."
cd "${APP_DIR}/frontend"
npm run build

log "Building backend..."
cd "${APP_DIR}/backend"
npx tsc

# ---- 8. Environment File ----------------------------------------------------
if [[ ! -f "${APP_DIR}/backend/.env" ]]; then
  warn "No .env file found. Creating a template at ${APP_DIR}/backend/.env"
  cat > "${APP_DIR}/backend/.env" <<'ENVEOF'
NODE_ENV=production
PORT=3001
CORS_ORIGIN=http://localhost

# Database
DB_HOST=localhost
DB_PORT=5432
DB_NAME=roboops
DB_USER=postgres
DB_PASSWORD=CHANGE_ME

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=

# JWT — CHANGE THESE IN PRODUCTION
JWT_SECRET=CHANGE_ME_TO_A_LONG_RANDOM_STRING
JWT_EXPIRES_IN=1h
JWT_REFRESH_SECRET=CHANGE_ME_TO_ANOTHER_LONG_RANDOM_STRING
JWT_REFRESH_EXPIRES_IN=7d

# Gemini AI
GEMINI_API_KEY=
ENVEOF
  warn "IMPORTANT: Edit ${APP_DIR}/backend/.env with your real credentials before going live."
fi

# ---- 9. Configure Nginx -----------------------------------------------------
log "Configuring Nginx..."
cp "${APP_DIR}/deployment/nginx/roboops.conf" "/etc/nginx/sites-available/${NGINX_CONF_NAME}"

# Disable default site if it exists
rm -f /etc/nginx/sites-enabled/default 2>/dev/null || true

# Enable our site
ln -sf "/etc/nginx/sites-available/${NGINX_CONF_NAME}" "/etc/nginx/sites-enabled/${NGINX_CONF_NAME}"

# Validate Nginx config
nginx -t

# Reload Nginx
systemctl enable nginx
systemctl reload nginx

log "Nginx configured and reloaded."

# ---- 10. Start PM2 ----------------------------------------------------------
log "Starting application with PM2..."
cd "${APP_DIR}"
pm2 start deployment/ecosystem.config.js

# Save PM2 process list so it restarts on reboot
pm2 save

# Set up PM2 startup script (systemd)
pm2 startup systemd -u root --hp /root 2>/dev/null || true

log "PM2 process started."

# ---- 11. Firewall (optional — ufw) ------------------------------------------
if command -v ufw &>/dev/null; then
  log "Configuring firewall (ufw)..."
  ufw allow 'Nginx Full' 2>/dev/null || true
  ufw allow OpenSSH 2>/dev/null || true
fi

# ---- Done! -------------------------------------------------------------------
SERVER_IP=$(hostname -I | awk '{print $1}' 2>/dev/null || echo "your-server-ip")

echo ""
echo -e "${GREEN}=============================================================${NC}"
echo -e "${GREEN}  RoboOps AI — Setup Complete!${NC}"
echo -e "${GREEN}=============================================================${NC}"
echo ""
echo -e "  Application URL:  ${YELLOW}http://${SERVER_IP}${NC}"
echo -e "  API endpoint:     ${YELLOW}http://${SERVER_IP}/api${NC}"
echo ""
echo -e "  PM2 status:       pm2 status"
echo -e "  PM2 logs:         pm2 logs roboops-backend"
echo -e "  Nginx logs:       tail -f /var/log/nginx/roboops_*.log"
echo ""
echo -e "  ${RED}REMINDER: Edit ${APP_DIR}/backend/.env with real credentials.${NC}"
echo -e "${GREEN}=============================================================${NC}"
