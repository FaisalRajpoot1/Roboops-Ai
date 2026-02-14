# =============================================================================
# RoboOps AI — Multi-Stage Dockerfile
# =============================================================================
# Produces a lean production image (~180 MB) with:
#   - Pre-built React frontend (static files)
#   - Compiled Express backend (Node.js)
#
# Build:  docker build -f deployment/Dockerfile -t roboops-ai .
# Run:    docker run -p 3001:3001 --env-file .env roboops-ai
# =============================================================================

# ---------------------------------------------------------------------------
# Stage 1: Build the frontend
# ---------------------------------------------------------------------------
FROM node:20-alpine AS frontend-build

WORKDIR /app/frontend

# Install dependencies first (layer cache optimisation)
COPY frontend/package.json frontend/package-lock.json* ./
RUN npm ci

# Copy source and build
COPY frontend/ ./
RUN npm run build


# ---------------------------------------------------------------------------
# Stage 2: Build the backend
# ---------------------------------------------------------------------------
FROM node:20-alpine AS backend-build

WORKDIR /app/backend

# Install dependencies (including devDependencies for tsc)
COPY backend/package.json backend/package-lock.json* ./
RUN npm ci

# Copy source and compile
COPY backend/ ./
RUN npx tsc

# Prune devDependencies so only production deps remain
RUN npm ci --omit=dev


# ---------------------------------------------------------------------------
# Stage 3: Production image
# ---------------------------------------------------------------------------
FROM node:20-alpine AS production

# Security: run as non-root user
RUN addgroup -S roboops && adduser -S roboops -G roboops

WORKDIR /app

# Copy compiled backend + production node_modules
COPY --from=backend-build /app/backend/dist       ./backend/dist
COPY --from=backend-build /app/backend/node_modules ./backend/node_modules
COPY --from=backend-build /app/backend/package.json ./backend/package.json

# Copy built frontend static files
COPY --from=frontend-build /app/frontend/dist      ./frontend/dist

# Environment defaults (can be overridden at runtime)
ENV NODE_ENV=production \
    PORT=3001

EXPOSE 3001

# Switch to non-root user
USER roboops

# Health check — ping the API
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:3001/api/health || exit 1

CMD ["node", "backend/dist/server.js"]
