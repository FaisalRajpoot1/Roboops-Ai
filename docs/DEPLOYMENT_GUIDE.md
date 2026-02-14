# RoboOps AI -- Deployment Guide

Step-by-step instructions for deploying RoboOps AI in local development, production, and Docker environments.

---

## Table of Contents

- [Prerequisites](#prerequisites)
- [Local Development Setup](#local-development-setup)
- [Production Deployment (Ubuntu/Debian)](#production-deployment-ubuntudebian)
  - [Server Provisioning](#1-server-provisioning)
  - [Install Node.js](#2-install-nodejs-20-lts)
  - [Clone and Build](#3-clone-and-build-the-project)
  - [PM2 Process Manager](#4-set-up-pm2-process-manager)
  - [Nginx Reverse Proxy](#5-configure-nginx-reverse-proxy)
  - [SSL with Let's Encrypt](#6-ssl-setup-with-lets-encrypt)
  - [Systemd Service](#7-systemd-service-optional)
  - [Firewall Configuration](#8-firewall-configuration)
- [Docker Deployment](#docker-deployment)
- [Environment Variables Reference](#environment-variables-reference)
- [Health Checks and Monitoring](#health-checks-and-monitoring)
- [Backup and Recovery](#backup-and-recovery)
- [Troubleshooting](#troubleshooting)

---

## Prerequisites

### Minimum Requirements

| Requirement | Version | Notes |
|:------------|:--------|:------|
| **Node.js** | 20 LTS or later | Required for both frontend build and backend runtime |
| **npm** | 9 or later | Bundled with Node.js 20 |
| **Git** | 2.x | For cloning the repository |

### Recommended Production Server

| Resource | Recommendation |
|:---------|:---------------|
| OS | Ubuntu 24.04 LTS or Debian 12 |
| CPU | 4 vCPU |
| RAM | 8 GB |
| Disk | 40 GB SSD |
| Network | Public IP with ports 80 and 443 open |

> **Note:** No database (PostgreSQL/Redis) is required. The simulation engine runs entirely in memory.

---

## Local Development Setup

### Step 1: Clone the Repository

```bash
git clone https://github.com/your-username/roboops-ai.git
cd roboops-ai
```

### Step 2: Install Dependencies

```bash
# Install root dependencies (concurrently)
npm install

# Install frontend dependencies
cd frontend && npm install && cd ..

# Install backend dependencies
cd backend && npm install && cd ..
```

### Step 3: Configure Environment (Optional)

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env` to customize settings. The defaults work out of the box for development:

```ini
NODE_ENV=development
PORT=3001
CORS_ORIGIN=http://localhost:5173
JWT_SECRET=your-secret-here
GEMINI_API_KEY=                    # Optional: leave empty for mock AI
```

### Step 4: Start Development Servers

```bash
# Run both frontend and backend concurrently
npm run dev
```

This starts:
- **Frontend** (Vite dev server): http://localhost:5173
- **Backend** (Express + WebSocket): http://localhost:3001

Alternatively, run them individually in separate terminals:

```bash
# Terminal 1: Frontend
npm run dev:frontend

# Terminal 2: Backend
npm run dev:backend
```

### Step 5: Verify

1. Open http://localhost:5173 in your browser
2. Log in with `admin@roboops.ai` / `admin123`
3. Verify the dashboard shows live robot data updating every 2 seconds
4. Check the health endpoint: `curl http://localhost:3001/api/health`

---

## Production Deployment (Ubuntu/Debian)

### 1. Server Provisioning

Provision a server (cloud VM or bare metal) running Ubuntu 24.04 LTS. Ensure SSH access is configured.

```bash
# Connect to your server
ssh root@your-server-ip

# Update system packages
sudo apt update && sudo apt upgrade -y

# Install essential tools
sudo apt install -y build-essential curl git ufw
```

### 2. Install Node.js 20 LTS

```bash
# Install Node.js 20 via NodeSource
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Verify installation
node --version   # Should show v20.x.x
npm --version    # Should show 9.x.x or later
```

### 3. Clone and Build the Project

```bash
# Create application directory
sudo mkdir -p /var/www/roboops
sudo chown $USER:$USER /var/www/roboops

# Clone repository
cd /var/www/roboops
git clone https://github.com/your-username/roboops-ai.git .

# Install dependencies
npm install
cd frontend && npm install && cd ..
cd backend && npm install && cd ..

# Configure environment
cp backend/.env.example backend/.env
```

Edit the production environment file:

```bash
nano backend/.env
```

Set production values:

```ini
NODE_ENV=production
PORT=3001
CORS_ORIGIN=https://your-domain.com
JWT_SECRET=generate-a-strong-random-secret-here
JWT_EXPIRES_IN=1h
JWT_REFRESH_SECRET=generate-another-strong-secret-here
JWT_REFRESH_EXPIRES_IN=7d
GEMINI_API_KEY=your-gemini-api-key-here
```

> **Generating a secure secret:**
> ```bash
> openssl rand -base64 64
> ```

Build the applications:

```bash
# Build frontend (outputs to frontend/dist/)
npm run build:frontend

# Build backend (compiles TypeScript to backend/dist/)
npm run build:backend
```

### 4. Set Up PM2 Process Manager

PM2 keeps the backend running, handles restarts on crash, and manages log rotation.

```bash
# Install PM2 globally
sudo npm install -g pm2

# Start the backend
cd /var/www/roboops/backend
pm2 start dist/server.js --name roboops-backend

# Configure PM2 to start on system boot
pm2 startup systemd
# (Run the command it outputs, e.g.:)
# sudo env PATH=$PATH:/usr/bin pm2 startup systemd -u ubuntu --hp /home/ubuntu

# Save the PM2 process list
pm2 save
```

Useful PM2 commands:

```bash
pm2 status                    # View running processes
pm2 logs roboops-backend      # View live logs
pm2 restart roboops-backend   # Restart the backend
pm2 stop roboops-backend      # Stop the backend
pm2 monit                     # Interactive monitoring dashboard
```

### 5. Configure Nginx Reverse Proxy

Install Nginx:

```bash
sudo apt install -y nginx
```

Copy the provided Nginx configuration:

```bash
sudo cp /var/www/roboops/deployment/nginx/roboops.conf /etc/nginx/sites-available/roboops
```

Edit the server name:

```bash
sudo nano /etc/nginx/sites-available/roboops
```

Update the `server_name` directive:

```nginx
server_name your-domain.com www.your-domain.com;
```

Ensure the `root` directive points to the frontend build:

```nginx
root /var/www/roboops/frontend/dist;
```

Enable the site and test:

```bash
# Remove default site
sudo rm -f /etc/nginx/sites-enabled/default

# Enable RoboOps site
sudo ln -s /etc/nginx/sites-available/roboops /etc/nginx/sites-enabled/roboops

# Test configuration
sudo nginx -t

# Reload Nginx
sudo systemctl reload nginx
sudo systemctl enable nginx
```

**Key Nginx configuration sections:**

| Section | Purpose |
|:--------|:--------|
| `location /` | Serves the React SPA from `frontend/dist/`, with fallback to `index.html` for client-side routing |
| `location /api/` | Proxies REST API requests to the Node.js backend on port 3001 |
| `location /socket.io/` | Proxies WebSocket connections with `Upgrade` and `Connection` headers |
| Static assets | Aggressive caching (1 year) for Vite-hashed files |
| Gzip | Compresses text, CSS, JavaScript, JSON, and SVG |

### 6. SSL Setup with Let's Encrypt

Install Certbot:

```bash
sudo apt install -y certbot python3-certbot-nginx
```

Obtain and install a certificate:

```bash
sudo certbot --nginx -d your-domain.com -d www.your-domain.com
```

Follow the prompts to:
1. Enter your email address for renewal notices
2. Accept the Terms of Service
3. Choose whether to redirect HTTP to HTTPS (recommended: yes)

Certbot automatically modifies the Nginx configuration to add SSL directives.

Verify auto-renewal:

```bash
sudo certbot renew --dry-run
```

Certbot installs a systemd timer that runs twice daily to check for certificate renewal.

### 7. Systemd Service (Optional)

As an alternative to PM2, you can use a systemd service:

Create the service file:

```bash
sudo nano /etc/systemd/system/roboops-backend.service
```

```ini
[Unit]
Description=RoboOps AI Backend
After=network.target

[Service]
Type=simple
User=www-data
WorkingDirectory=/var/www/roboops/backend
ExecStart=/usr/bin/node dist/server.js
Restart=on-failure
RestartSec=10
StandardOutput=syslog
StandardError=syslog
SyslogIdentifier=roboops-backend
Environment=NODE_ENV=production
EnvironmentFile=/var/www/roboops/backend/.env

[Install]
WantedBy=multi-user.target
```

Enable and start:

```bash
sudo systemctl daemon-reload
sudo systemctl enable roboops-backend
sudo systemctl start roboops-backend
sudo systemctl status roboops-backend
```

### 8. Firewall Configuration

```bash
# Allow SSH
sudo ufw allow OpenSSH

# Allow HTTP and HTTPS
sudo ufw allow 'Nginx Full'

# Enable firewall
sudo ufw enable

# Verify
sudo ufw status
```

Expected output:

```
Status: active

To                         Action      From
--                         ------      ----
OpenSSH                    ALLOW       Anywhere
Nginx Full                 ALLOW       Anywhere
OpenSSH (v6)               ALLOW       Anywhere (v6)
Nginx Full (v6)            ALLOW       Anywhere (v6)
```

> **Important:** Do NOT expose port 3001 directly. All traffic should flow through Nginx.

---

## Docker Deployment

### Dockerfile (Backend)

Create `backend/Dockerfile`:

```dockerfile
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine
WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./
ENV NODE_ENV=production
EXPOSE 3001
CMD ["node", "dist/server.js"]
```

### Dockerfile (Frontend)

Create `frontend/Dockerfile`:

```dockerfile
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
```

### Docker Compose

Create `docker-compose.yml` at the project root:

```yaml
version: '3.8'

services:
  backend:
    build: ./backend
    ports:
      - "3001:3001"
    environment:
      - NODE_ENV=production
      - PORT=3001
      - CORS_ORIGIN=http://localhost
      - JWT_SECRET=${JWT_SECRET:-change-me-in-production}
      - GEMINI_API_KEY=${GEMINI_API_KEY:-}
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "wget", "--no-verbose", "--tries=1", "--spider", "http://localhost:3001/api/health"]
      interval: 30s
      timeout: 10s
      retries: 3

  frontend:
    build: ./frontend
    ports:
      - "80:80"
    depends_on:
      - backend
    restart: unless-stopped

```

### Running with Docker Compose

```bash
# Build and start all services
docker compose up -d --build

# View logs
docker compose logs -f

# Stop all services
docker compose down
```

---

## Environment Variables Reference

All environment variables are configured in `backend/.env`. Below is the complete reference:

| Variable | Default | Required | Description |
|:---------|:--------|:---------|:------------|
| `NODE_ENV` | `development` | No | Environment: `development` or `production` |
| `PORT` | `3001` | No | Backend HTTP server port |
| `CORS_ORIGIN` | `http://localhost:5173` | No | Allowed CORS origin (set to your frontend URL in production) |
| `JWT_SECRET` | `dev-jwt-secret-change-in-production` | **Yes (production)** | Secret key for signing JWT tokens. Use a strong random value. |
| `JWT_EXPIRES_IN` | `1h` | No | JWT token expiry duration (e.g., `15m`, `1h`, `24h`) |
| `JWT_REFRESH_SECRET` | `dev-refresh-secret-change-in-production` | **Yes (production)** | Secret key for refresh tokens |
| `JWT_REFRESH_EXPIRES_IN` | `7d` | No | Refresh token expiry (e.g., `7d`, `30d`) |
| `GEMINI_API_KEY` | *(empty)* | No | Google Gemini API key. When empty, the AI Copilot uses mock responses. |
| `DB_HOST` | `localhost` | No | PostgreSQL host (not used in demo mode) |
| `DB_PORT` | `5432` | No | PostgreSQL port (not used in demo mode) |
| `DB_NAME` | `roboops` | No | Database name (not used in demo mode) |
| `DB_USER` | `postgres` | No | Database user (not used in demo mode) |
| `DB_PASSWORD` | `postgres` | No | Database password (not used in demo mode) |
| `REDIS_HOST` | `localhost` | No | Redis host (not used in demo mode) |
| `REDIS_PORT` | `6379` | No | Redis port (not used in demo mode) |
| `REDIS_PASSWORD` | *(empty)* | No | Redis password (not used in demo mode) |

### Production Environment Checklist

- [ ] `NODE_ENV` set to `production`
- [ ] `JWT_SECRET` is a strong, unique random string (64+ characters)
- [ ] `JWT_REFRESH_SECRET` is a different strong random string
- [ ] `CORS_ORIGIN` matches your production frontend URL exactly
- [ ] `GEMINI_API_KEY` is set if you want real AI responses (optional)
- [ ] `.env` file permissions are restricted: `chmod 600 backend/.env`

---

## Health Checks and Monitoring

### Health Endpoint

```bash
curl http://localhost:3001/api/health
```

Response:

```json
{
  "success": true,
  "message": "Success",
  "data": {
    "status": "ok",
    "timestamp": "2026-02-12T14:30:00.000Z",
    "uptime": 3456.78
  }
}
```

### PM2 Monitoring

```bash
# Real-time process monitoring
pm2 monit

# Process status overview
pm2 status

# View application logs
pm2 logs roboops-backend --lines 100

# View error logs only
pm2 logs roboops-backend --err --lines 50
```

### Nginx Logs

```bash
# Access log
sudo tail -f /var/log/nginx/roboops_access.log

# Error log
sudo tail -f /var/log/nginx/roboops_error.log
```

### Application Logs (Winston)

The backend uses Winston for structured logging. In development, logs are output to the console. In production, configure Winston transports for file output or a remote logging service.

---

## Backup and Recovery

### Application Code

Since the application runs in-memory (no database), the primary backup target is the application code itself:

```bash
# Backup the deployment directory
tar -czf roboops-backup-$(date +%Y%m%d).tar.gz /var/www/roboops/
```

### Environment Configuration

```bash
# Backup environment file (contains secrets)
cp /var/www/roboops/backend/.env /var/www/roboops/backend/.env.backup
```

### Recovery Steps

1. Restore application files from backup or re-clone from Git
2. Restore `backend/.env` from backup
3. Run `npm install` in root, frontend, and backend directories
4. Rebuild: `npm run build`
5. Restart PM2: `pm2 restart roboops-backend`

---

## Troubleshooting

### Common Issues

#### Backend fails to start

**Symptom:** `Error: Cannot find module './dist/server.js'`

**Solution:** Build the backend first:
```bash
cd backend && npm run build
```

---

#### Port 3001 already in use

**Symptom:** `Error: listen EADDRINUSE: address already in use :::3001`

**Solution:** Find and kill the existing process:
```bash
# Linux
lsof -i :3001
kill -9 <PID>

# Or change the port in .env
PORT=3002
```

---

#### CORS errors in browser console

**Symptom:** `Access to XMLHttpRequest has been blocked by CORS policy`

**Solution:** Ensure `CORS_ORIGIN` in `backend/.env` matches your frontend URL exactly (including protocol and port):
```ini
# Development
CORS_ORIGIN=http://localhost:5173

# Production
CORS_ORIGIN=https://your-domain.com
```

---

#### WebSocket connection fails

**Symptom:** Socket.io falls back to polling or disconnects repeatedly

**Solution:**
1. Check that the Nginx WebSocket proxy is configured correctly (see the `/socket.io/` location block)
2. Verify the `proxy_set_header Upgrade` and `Connection "upgrade"` directives are present
3. Ensure the backend is running and accessible on port 3001 from localhost

---

#### Nginx returns 502 Bad Gateway

**Symptom:** Nginx serves a 502 page for API requests

**Solution:**
1. Check if the backend is running: `pm2 status`
2. Check backend logs: `pm2 logs roboops-backend`
3. Verify the upstream port matches: `server 127.0.0.1:3001` in `roboops.conf`
4. Restart the backend: `pm2 restart roboops-backend`

---

#### SSL certificate renewal fails

**Symptom:** Certbot renewal error or expired certificate

**Solution:**
```bash
# Check certificate status
sudo certbot certificates

# Force renewal
sudo certbot renew --force-renewal

# Reload Nginx after renewal
sudo systemctl reload nginx
```

---

#### Frontend shows blank white page

**Symptom:** The page loads but shows nothing

**Solution:**
1. Open browser developer tools (F12) and check the Console for errors
2. Verify the frontend was built: `ls frontend/dist/`
3. Verify the Nginx `root` directive points to the correct path
4. Check that `try_files $uri $uri/ /index.html` is present for SPA fallback

---

#### AI Copilot returns mock responses in production

**Symptom:** AI responses show `"model": "mock"` instead of `"model": "gemini"`

**Solution:** Set the `GEMINI_API_KEY` environment variable:
1. Obtain an API key from [Google AI Studio](https://aistudio.google.com/)
2. Add it to `backend/.env`: `GEMINI_API_KEY=your-key-here`
3. Restart the backend: `pm2 restart roboops-backend`

---

#### High memory usage

**Symptom:** Node.js process consuming excessive memory

**Solution:** The simulation engine maintains rolling buffers with maximum sizes:
- Logs: 500 entries max
- Alerts: rolling buffer
- Tasks: rolling buffer

If memory grows beyond expected limits, restart the backend:
```bash
pm2 restart roboops-backend
```

---

### Useful Diagnostic Commands

```bash
# Check if backend is listening
ss -tlnp | grep 3001

# Check Nginx configuration
sudo nginx -t

# View PM2 process details
pm2 show roboops-backend

# Test API health
curl -s http://localhost:3001/api/health | jq .

# Check disk usage
df -h

# Check memory usage
free -m

# View system logs
journalctl -u roboops-backend -f
```
