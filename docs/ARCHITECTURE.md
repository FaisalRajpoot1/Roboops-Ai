# RoboOps AI -- System Architecture

Detailed technical architecture documentation for the RoboOps AI platform.

---

## Table of Contents

- [High-Level Architecture](#high-level-architecture)
- [Component Descriptions](#component-descriptions)
- [Data Flow](#data-flow)
- [Technology Choices and Rationale](#technology-choices-and-rationale)
- [Project File Structure](#project-file-structure)
- [Frontend Architecture](#frontend-architecture)
- [Backend Architecture](#backend-architecture)
- [Simulation Engine](#simulation-engine)
- [AI Service Architecture](#ai-service-architecture)
- [Security Architecture](#security-architecture)
- [Real-Time Communication](#real-time-communication)
- [Key Design Decisions](#key-design-decisions)

---

## High-Level Architecture

```
+=====================================================================+
|                                                                     |
|                      CLIENT (Browser)                               |
|                                                                     |
|   +-----------------------------------------------------------+    |
|   |              Frontend (React 19 + TypeScript)              |    |
|   |                                                            |    |
|   |   +----------+  +----------+  +----------+  +---------+   |    |
|   |   | Dashboard |  |  Tasks   |  |Analytics |  |   AI    |   |    |
|   |   |  (3D Map) |  | Manager  |  | Charts   |  | Copilot |   |    |
|   |   +----------+  +----------+  +----------+  +---------+   |    |
|   |   +----------+  +----------+  +----------+                 |    |
|   |   |  Alerts  |  |   Logs   |  | Settings |                 |    |
|   |   +----------+  +----------+  +----------+                 |    |
|   |                                                            |    |
|   |   [Redux Toolkit]  [React Router 7]  [Socket.io Client]   |    |
|   +----------------------------+-------------------------------+    |
|                                |                                    |
+================================|====================================+
                                 |
            REST API (HTTP)      |      WebSocket (Socket.io)
            :3001/api/*          |      :3001/socket.io/
                                 |
+================================|====================================+
|                                |                                    |
|                      SERVER (Node.js 20)                            |
|                                                                     |
|   +-----------------------------------------------------------+    |
|   |              Express Application Layer                     |    |
|   |                                                            |    |
|   |   [Helmet]  [CORS]  [Compression]  [Rate Limiter]         |    |
|   |   [JSON Parser]  [Request Logger]  [Error Handler]         |    |
|   +----------------------------+-------------------------------+    |
|                                |                                    |
|   +----------------------------v-------------------------------+    |
|   |                   Routing Layer                             |    |
|   |                                                            |    |
|   |   /auth    /robots    /tasks    /analytics                 |    |
|   |   /ai      /alerts    /logs     /health                   |    |
|   +----------------------------+-------------------------------+    |
|                                |                                    |
|   +----------------------------v-------------------------------+    |
|   |                Controller Layer                             |    |
|   |                                                            |    |
|   |   auth.ctrl  robots.ctrl  tasks.ctrl  analytics.ctrl      |    |
|   |   ai.ctrl    alerts.ctrl  logs.ctrl                        |    |
|   +----------+----------------+----------------+---------------+    |
|              |                |                |                    |
|   +----------v-----+  +------v-------+  +-----v-----------+       |
|   |  Simulation     |  |  Gemini AI   |  |  WebSocket      |       |
|   |  Engine         |  |  Service     |  |  Handler        |       |
|   |                 |  |              |  |                  |       |
|   | - 3 Robots      |  | - Gemini API |  | - Socket.io     |       |
|   | - Task Queue    |  | - Mock AI    |  | - Fleet Room    |       |
|   | - Battery Sim   |  | - Context    |  | - Robot Rooms   |       |
|   | - Alert Gen     |  |   Injection  |  | - Broadcasting  |       |
|   | - Log Collector |  |              |  |                  |       |
|   | - KPI Agg       |  +--------------+  +------------------+       |
|   +-----------------+                                               |
|                                                                     |
+=====================================================================+
```

---

## Component Descriptions

### Frontend Application

The frontend is a React 19 Single Page Application (SPA) built with TypeScript and Vite. It provides seven main views: Dashboard, Tasks, Analytics, AI Copilot, Alerts, Logs, and Settings. State is managed centrally through Redux Toolkit, and real-time updates arrive via a persistent Socket.io connection.

**Key responsibilities:**
- Render the 3D hospital map with live robot positions (Three.js / React Three Fiber)
- Display real-time fleet telemetry, task progress, and alert feeds
- Provide task creation and management workflows
- Host the conversational AI chat interface
- Visualize analytics through interactive Recharts charts
- Handle authentication flows and route protection

### Backend Application

The backend is a Node.js 20 application using Express 4.21 as the web framework. It serves both the REST API and the WebSocket server from a single HTTP server instance. The backend is designed to run entirely without external databases for the demo -- all state lives in the simulation engine's memory.

**Key responsibilities:**
- Serve RESTful API endpoints for all data operations
- Manage JWT-based authentication and role-based authorization
- Run the simulation engine on a 2-second tick cycle
- Broadcast real-time events to connected WebSocket clients
- Proxy AI requests to Google Gemini (or fall back to mock responses)
- Apply security middleware (Helmet, CORS, rate limiting)

### Simulation Engine

The simulation engine (`SimulationService`) is the core data source for the entire platform. It runs as a singleton service within the backend process, ticking every 2 seconds to advance the simulation.

**What it models:**
- 3 autonomous delivery robots (Atlas, Nova, Titan) with realistic battery, position, speed, and sensor data
- A hospital environment with 10 patient rooms, pharmacy, laboratory, nurse station, corridors, and charging stations
- Full task lifecycle: creation, auto-assignment, progress tracking, completion, failure injection
- Alert generation: obstacle detection, low battery warnings, motor faults, communication failures
- Activity logs: 500+ rolling log entries capturing every meaningful fleet event

### AI Service

The Gemini AI Service wraps Google's Gemini 2.0 Flash model with fleet-context injection. Every AI request is enriched with the current simulation state -- robot positions, battery levels, active tasks, recent failures, and performance metrics -- enabling context-aware responses.

**Fallback behavior:** When no `GEMINI_API_KEY` is configured, the service automatically switches to an intelligent mock mode that generates realistic responses based on actual fleet data. This ensures the AI Copilot is always functional without any external dependencies.

---

## Data Flow

### Initial Page Load

```
Browser                     Backend
  |                            |
  |-- GET /api/auth/login ---->|  (authenticate)
  |<---- JWT token ------------|
  |                            |
  |-- GET /api/robots -------->|  (fetch initial fleet state)
  |<---- Robot[] ------------- |
  |                            |
  |-- GET /api/tasks --------->|  (fetch task list)
  |<---- Task[] --------------|
  |                            |
  |-- WebSocket connect ------>|  (establish persistent connection)
  |<---- join 'fleet' room ---|
  |                            |
```

### Real-Time Update Cycle (every 2 seconds)

```
Simulation Engine              WebSocket Handler           Frontend
  |                               |                          |
  | [tick]                        |                          |
  | - Update robot positions      |                          |
  | - Drain/charge batteries      |                          |
  | - Advance task progress       |                          |
  | - Check for failures          |                          |
  | - Generate alerts             |                          |
  | - Write log entries           |                          |
  |                               |                          |
  |-- emit('robot:update') ------>|                          |
  |                               |-- robot:update --------->|  (update Redux store)
  |-- emit('task:update') ------->|                          |
  |                               |-- task:update ---------->|  (update task list)
  |-- emit('alert:new') -------->|                          |
  |                               |-- alert:new ------------>|  (show toast / add to feed)
  |-- emit('fleet:status') ----->|                          |
  |                               |-- fleet:status --------->|  (refresh overview cards)
  |                               |                          |
```

### Task Creation Flow

```
User Action          Frontend            Backend               Simulation
  |                    |                    |                      |
  | [Fill form]        |                    |                      |
  |                    |                    |                      |
  | [Submit] --------->|                    |                      |
  |                    |-- POST /tasks ---->|                      |
  |                    |                    |-- createTask() ----->|
  |                    |                    |                      | [validate]
  |                    |                    |                      | [auto-assign robot]
  |                    |                    |                      | [add to queue]
  |                    |                    |<---- Task object ----|
  |                    |<---- 201 Task -----|                      |
  |                    |                    |                      |
  |                    |                    |-- broadcast -------->|
  |                    |<-- task:created ---|  (WS to all clients) |
  |                    |                    |                      |
  | [See new task]     |                    |                      |
```

### AI Chat Flow

```
User                   Frontend            Backend              Gemini API
  |                      |                    |                     |
  | [Type question] ---->|                    |                     |
  |                      |-- POST /ai/chat -->|                     |
  |                      |                    | [inject fleet       |
  |                      |                    |  context into       |
  |                      |                    |  system prompt]     |
  |                      |                    |                     |
  |                      |                    |-- Chat request ---->|
  |                      |                    |<---- Response ------|
  |                      |                    |                     |
  |                      |                    | [format response]   |
  |                      |<---- AI response --|                     |
  | [See AI answer] <----|                    |                     |
```

---

## Technology Choices and Rationale

### Frontend

| Technology | Version | Why |
|:-----------|:--------|:----|
| **React** | 19 | Industry-standard UI library with excellent ecosystem. Concurrent features enable smooth real-time updates. |
| **TypeScript** | 5.9 | Strict typing catches bugs at compile time, enables excellent IDE support, and documents interfaces. |
| **Vite** | 7 | Fastest build tool available. Hot Module Replacement (HMR) gives sub-second feedback during development. |
| **Tailwind CSS** | 4 | Utility-first approach eliminates CSS naming debates and produces smaller production bundles via tree-shaking. |
| **Shadcn/ui** | Latest | Pre-built accessible components (based on Radix UI) that can be customized and owned in the codebase. |
| **Redux Toolkit** | 2 | Predictable state management with built-in immutability (Immer), devtools, and RTK patterns. |
| **React Router** | 7 | Standard routing library for React SPAs. Supports lazy loading for code splitting. |
| **Socket.io Client** | 4.8 | Reliable WebSocket client with automatic reconnection, fallback to long-polling, and event-based API. |
| **Three.js / R3F** | 0.182 / 9 | Hardware-accelerated 3D rendering for the live hospital map. React Three Fiber provides a declarative React API. |
| **Recharts** | 3 | Composable SVG charting library built on D3 with native React component API. |
| **Axios** | 1.13 | HTTP client with interceptors for automatic token attachment and response transformation. |

### Backend

| Technology | Version | Why |
|:-----------|:--------|:----|
| **Node.js** | 20 LTS | JavaScript/TypeScript runtime enabling full-stack code sharing. Event-driven architecture ideal for real-time systems. |
| **Express** | 4.21 | Minimal, well-documented web framework. Massive middleware ecosystem. |
| **TypeScript** | 5.5 | Same typing benefits as frontend. Shared type definitions between frontend and backend. |
| **Socket.io** | 4.7 | Production-grade WebSocket server with rooms, namespaces, acknowledgments, and graceful degradation. |
| **Winston** | 3.14 | Structured JSON logging with configurable transports (console, file, remote). |
| **jsonwebtoken** | 9 | Standard JWT library for stateless authentication. |
| **Helmet** | 7 | Sets security-related HTTP headers automatically (CSP, HSTS, XSS protection). |
| **express-rate-limit** | 7 | IP-based rate limiting to prevent API abuse. |
| **Google Generative AI** | 0.21 | Official SDK for Gemini API integration. |

### Why No Database?

For the hackathon demo, the entire backend runs in-memory. This was a deliberate decision:

1. **Zero setup friction** -- `npm install && npm run dev` gets the full platform running. No PostgreSQL, no Redis, no Docker.
2. **Deterministic demo** -- Every restart produces a fresh, consistent state for demo presentations.
3. **Faster development** -- No migrations, no ORM configuration, no connection management.
4. **Architecture ready** -- TypeORM entities and database configuration exist in the codebase. Switching to persistent storage requires only connecting the simulation service to the database layer.

---

## Project File Structure

```
roboops-ai/
|
|-- package.json                        # Root: concurrently, dev/build scripts
|-- BUILD_PLAN.md                       # Build plan and timeline
|
|-- frontend/                           # ---- React SPA ----
|   |-- package.json
|   |-- vite.config.ts                  # Vite build config, proxy, aliases
|   |-- tsconfig.json                   # TypeScript config (strict mode)
|   |-- index.html                      # HTML entry point
|   |-- src/
|   |   |-- main.tsx                    # App bootstrap (Provider, Router, StrictMode)
|   |   |-- App.tsx                     # Route definitions with lazy loading
|   |   |-- index.css                   # Tailwind directives + global styles
|   |   |
|   |   |-- components/
|   |   |   |-- layout/                 # Header, Sidebar, MainLayout
|   |   |   |-- dashboard/             # LiveMap, RobotCard, FleetOverview,
|   |   |   |                          # MetricsPanel, TaskQueue, QuickActions
|   |   |   |-- tasks/                 # TaskCreator, TaskList, TaskCard,
|   |   |   |                          # TaskDetails, TaskFilters, PriorityBadge
|   |   |   |-- analytics/            # PerformanceCharts, EfficiencyMetrics,
|   |   |   |                          # HeatmapView, ExportData
|   |   |   |-- ai-copilot/           # ChatInterface, QuickQuestions,
|   |   |   |                          # SuggestionsPanel
|   |   |   |-- alerts/               # AlertsPanel, AlertCard, AlertFilters
|   |   |   |-- logs/                  # LogViewer, LogFilters
|   |   |   |-- auth/                  # ProtectedRoute, LoginForm
|   |   |   |-- common/               # ErrorBoundary, LoadingSpinner, Toast
|   |   |
|   |   |-- pages/                     # Route-level page components
|   |   |   |-- Dashboard.tsx          # / (default route)
|   |   |   |-- Tasks.tsx              # /tasks
|   |   |   |-- Analytics.tsx          # /analytics
|   |   |   |-- AICopilot.tsx          # /ai-copilot
|   |   |   |-- Alerts.tsx             # /alerts
|   |   |   |-- Logs.tsx               # /logs
|   |   |   |-- Settings.tsx           # /settings
|   |   |   |-- Login.tsx              # /login
|   |   |   |-- Register.tsx           # /register
|   |   |
|   |   |-- store/                     # Redux Toolkit store
|   |   |   |-- index.ts               # configureStore
|   |   |   |-- hooks.ts               # useAppSelector, useAppDispatch
|   |   |   |-- slices/                # robotsSlice, tasksSlice, analyticsSlice,
|   |   |                              # alertsSlice, logsSlice, uiSlice
|   |   |
|   |   |-- hooks/                     # Custom React hooks
|   |   |-- services/                  # API client (Axios), WebSocket service
|   |   |-- types/                     # Shared TypeScript interfaces
|   |   |-- utils/                     # Constants, formatters, helpers
|   |   |-- config/                    # API base URL, app config
|   |   |-- lib/                       # Utility functions (cn, etc.)
|
|-- backend/                            # ---- Node.js API ----
|   |-- package.json
|   |-- tsconfig.json
|   |-- .env.example                   # Environment variable template
|   |-- src/
|   |   |-- server.ts                  # HTTP server + WebSocket init + sim start
|   |   |-- app.ts                     # Express app (middleware pipeline)
|   |   |
|   |   |-- routes/                    # Route definitions
|   |   |   |-- index.ts              # Aggregator: mounts all route groups
|   |   |   |-- auth.routes.ts        # /api/auth/*
|   |   |   |-- robots.routes.ts      # /api/robots/*
|   |   |   |-- tasks.routes.ts       # /api/tasks/*
|   |   |   |-- analytics.routes.ts   # /api/analytics/*
|   |   |   |-- ai.routes.ts          # /api/ai/*
|   |   |   |-- alerts.routes.ts      # /api/alerts/*
|   |   |   |-- logs.routes.ts        # /api/logs/*
|   |   |   |-- health.routes.ts      # /api/health
|   |   |
|   |   |-- controllers/              # Request handlers (thin layer)
|   |   |   |-- auth.controller.ts
|   |   |   |-- robots.controller.ts
|   |   |   |-- tasks.controller.ts
|   |   |   |-- analytics.controller.ts
|   |   |   |-- ai.controller.ts
|   |   |   |-- alerts.controller.ts
|   |   |   |-- logs.controller.ts
|   |   |
|   |   |-- services/                  # Business logic
|   |   |   |-- simulation.service.ts  # In-memory simulation engine (core)
|   |   |   |-- geminiAI.service.ts    # Gemini AI with mock fallback
|   |   |   |-- hospital.data.ts       # Hospital map, locations, distances
|   |   |
|   |   |-- middleware/                # Express middleware
|   |   |   |-- auth.middleware.ts     # JWT verification + RBAC
|   |   |   |-- validation.middleware.ts  # Request body validation
|   |   |   |-- errorHandler.middleware.ts  # Global error handler
|   |   |   |-- rateLimiter.middleware.ts   # IP-based rate limiting
|   |   |   |-- logger.middleware.ts        # Request/response logging
|   |   |
|   |   |-- websocket/                # Real-time communication
|   |   |   |-- handler.ts            # Socket.io init, rooms, broadcast fns
|   |   |   |-- events.ts             # Event name constants
|   |   |
|   |   |-- types/                     # TypeScript type definitions
|   |   |   |-- robot.types.ts         # Robot, Position, SensorData
|   |   |   |-- task.types.ts          # Task, TaskStatus, TaskType, TaskPriority
|   |   |   |-- api.types.ts           # ApiResponse, Alert, AuthenticatedRequest
|   |   |   |-- ai.types.ts            # AIChatResponse, ProactiveSuggestion
|   |   |   |-- simulation.types.ts    # LogEntry, KPIData, ChartData
|   |   |
|   |   |-- config/                    # Configuration
|   |   |   |-- environment.ts         # Env var loader with defaults
|   |   |   |-- logger.ts              # Winston logger config
|   |   |
|   |   |-- utils/                     # Utility functions
|   |       |-- responses.ts           # successResponse, errorResponse helpers
|
|-- deployment/                         # Production deployment
|   |-- nginx/
|   |   |-- roboops.conf               # Nginx reverse proxy config
|   |-- systemd/                       # Systemd service files
|   |-- ssl/                           # SSL/TLS setup scripts
|
|-- docs/                               # Documentation
|-- dev-notes/                          # Development notes and decisions
|-- tests/                              # Test suites
```

---

## Frontend Architecture

### State Management

The frontend uses **Redux Toolkit** for global state management with the following slice structure:

```
Redux Store
|
|-- robots      # Robot[], selected robot, loading state
|-- tasks       # Task[], filters, pagination, creation state
|-- analytics   # KPI data, chart data, time range
|-- alerts      # Alert[], filters, unacknowledged count
|-- logs        # LogEntry[], filters, pagination
|-- ui          # Sidebar state, theme, notifications
|-- auth        # User, token, authentication state
```

**Data flow pattern:**

1. On initial load, pages dispatch async thunks to fetch data from the REST API
2. Data is stored in Redux slices and rendered by React components
3. WebSocket events trigger slice updates, causing React to re-render affected components
4. User actions (create task, acknowledge alert) dispatch thunks that call the REST API, then update the store on success

### Routing

React Router 7 handles client-side routing with lazy-loaded page components for code splitting:

| Route | Page | Auth Required |
|:------|:-----|:-------------|
| `/login` | Login | No |
| `/register` | Register | No |
| `/` | Dashboard | Yes |
| `/tasks` | Tasks | Yes |
| `/analytics` | Analytics | Yes |
| `/ai-copilot` | AI Copilot | Yes |
| `/alerts` | Alerts | Yes |
| `/logs` | Logs | Yes |
| `/settings` | Settings | Yes |

The `ProtectedRoute` component checks for a valid JWT token before rendering child routes. Unauthenticated users are redirected to `/login`.

### Component Hierarchy

```
App
|-- ErrorBoundary
    |-- Routes
        |-- Login (public)
        |-- Register (public)
        |-- ProtectedRoute
            |-- MainLayout
                |-- Header (logo, search, notifications, user menu)
                |-- Sidebar (navigation links, collapse toggle)
                |-- [Page Content]
                    |-- Dashboard
                    |   |-- FleetOverview (online count, health, active tasks)
                    |   |-- LiveMap (Three.js 3D hospital map)
                    |   |-- RobotCard x3 (per-robot status)
                    |   |-- MetricsPanel (KPI cards)
                    |   |-- TaskQueue (active tasks mini-list)
                    |   |-- QuickActions (create task, emergency stop)
                    |
                    |-- Tasks
                    |   |-- TaskFilters (search, priority, status, robot)
                    |   |-- TaskCreator (creation form/modal)
                    |   |-- TaskList (tabbed table)
                    |   |   |-- TaskCard (per-task row)
                    |   |-- TaskDetails (detail modal)
                    |
                    |-- Analytics
                    |   |-- EfficiencyMetrics (KPI cards with trends)
                    |   |-- PerformanceCharts (line, bar, area, donut)
                    |   |-- HeatmapView (activity heatmap)
                    |   |-- ExportData (CSV export)
                    |
                    |-- AICopilot
                    |   |-- ChatInterface (message list, input)
                    |   |-- QuickQuestions (preset prompt buttons)
                    |   |-- SuggestionsPanel (proactive AI suggestions)
                    |
                    |-- Alerts
                    |   |-- AlertFilters (severity, acknowledged)
                    |   |-- AlertsPanel (alert feed)
                    |   |   |-- AlertCard (per-alert item)
                    |
                    |-- Logs
                    |   |-- LogFilters (level, robot, task, search)
                    |   |-- LogViewer (terminal-style log stream)
                    |
                    |-- Settings
```

---

## Backend Architecture

### Middleware Pipeline

Requests flow through the following middleware stack (in order):

```
Incoming Request
    |
    v
[Helmet]              -- Set security HTTP headers
    |
    v
[CORS]                -- Validate origin, set access control headers
    |
    v
[Compression]         -- Gzip response bodies
    |
    v
[JSON Parser]         -- Parse application/json bodies (10MB limit)
    |
    v
[URL-Encoded Parser]  -- Parse form bodies
    |
    v
[Request Logger]      -- Log method, path, status, duration
    |
    v
[Rate Limiter]        -- 100 req/min per IP (on specific routes)
    |
    v
[Route Matching]      -- Match to /api/* route
    |
    v
[Auth Middleware]      -- (Protected routes only) Verify JWT
    |
    v
[Validation]          -- (POST routes) Validate required body fields
    |
    v
[Controller]          -- Handle request, call services, return response
    |
    v
[Error Handler]       -- Catch unhandled errors, return 500
    |
    v
Response Sent
```

### Controller Pattern

Controllers are thin functions that:
1. Extract and validate request parameters
2. Call the simulation service (or AI service) for data
3. Format the response using `successResponse()` or `errorResponse()`
4. Handle errors with try/catch and appropriate HTTP status codes

Controllers never contain business logic. All fleet logic lives in the simulation engine.

---

## Simulation Engine

### Architecture

The simulation engine is implemented as a singleton class (`SimulationService`) that maintains all fleet state in memory.

```
SimulationService (singleton)
|
|-- State
|   |-- robots: Robot[]          (3 robots)
|   |-- tasks: Task[]            (rolling task queue)
|   |-- alerts: Alert[]          (rolling alert list)
|   |-- logs: LogEntry[]         (500 max rolling buffer)
|   |-- isRunning: boolean
|   |-- tickCount: number
|
|-- Tick Loop (every 2 seconds)
|   |-- updateRobotPositions()   (move toward task destination)
|   |-- updateBatteries()        (drain active, charge docked)
|   |-- advanceTaskProgress()    (increment progress for active tasks)
|   |-- checkForFailures()       (random failure injection)
|   |-- generateAlerts()         (obstacle, low battery, etc.)
|   |-- autoGenerateTasks()      (new task every ~20 seconds)
|   |-- autoAssignTasks()        (assign pending tasks to idle robots)
|   |-- writeLogs()              (capture events as log entries)
|   |-- emitEvents()             (notify registered callbacks)
|
|-- Event System
|   |-- onUpdate(callback)       (register listener)
|   |-- Events emitted:
|       |-- robot:update
|       |-- task:update
|       |-- task:created
|       |-- alert:new
|       |-- fleet:status
|
|-- Public API (called by controllers)
|   |-- getRobots() / getRobot(id)
|   |-- getTasks(filters?) / getTask(id)
|   |-- createTask(payload)
|   |-- cancelTask(id)
|   |-- updateRobot(id, fields)
|   |-- getAlerts(filters?) / acknowledgeAlert(id)
|   |-- getLogs(filters?)
|   |-- getKPIs() / getChartData()
```

### Task Auto-Assignment Algorithm

When a new task enters the queue and no robot is specified, the engine scores each available (idle or active) robot using a weighted formula:

```
Score = (Proximity * 0.40) + (Battery * 0.30) + (Performance * 0.30)

Where:
  Proximity  = 1 - (distance_to_pickup / max_distance)    [0..1]
  Battery    = robot.battery / 100                         [0..1]
  Performance = robot.successRate / 100                    [0..1]
```

The robot with the highest score is assigned the task.

### Simulated Robots

| Robot | ID | Specialization |
|:------|:---|:---------------|
| Atlas | `bot-01` | General-purpose AMR, high reliability |
| Nova | `bot-02` | Lab sample and supplies transport |
| Titan | `bot-03` | Heavy-duty equipment delivery |

### Hospital Map

The simulation models a hospital floor plan (50m x 30m) with these named locations:

- 10 patient rooms (Room 101 through Room 110)
- Pharmacy
- Laboratory
- Nurse Station
- Corridor A, Corridor B
- 3 Charging Stations

---

## AI Service Architecture

```
AI Request
    |
    v
geminiAI.service.ts
    |
    |-- [1] Collect fleet context
    |       - All robot states (position, battery, status)
    |       - Active tasks and recent completions
    |       - Recent alerts and failures
    |       - Performance metrics
    |
    |-- [2] Build system prompt
    |       - Role definition (fleet operations AI)
    |       - Injected fleet context as structured data
    |       - Response formatting instructions
    |
    |-- [3] Route request
    |       |
    |       |-- GEMINI_API_KEY present?
    |       |       |
    |       |       Yes --> Google Generative AI SDK
    |       |       |       |-- Gemini 2.0 Flash model
    |       |       |       |-- Send system prompt + user message + history
    |       |       |       |-- Return { message, suggestions, model: 'gemini' }
    |       |       |
    |       |       No  --> Mock AI Engine
    |       |               |-- Pattern-match user question
    |       |               |-- Generate response using real fleet data
    |       |               |-- Return { message, suggestions, model: 'mock' }
    |
    v
AI Response
```

### Mock AI Capabilities

The mock AI engine handles common question patterns without any external API:

- **Fleet status queries** -- responds with actual robot states from simulation
- **Failure analysis** -- finds relevant failed tasks and constructs a root cause narrative
- **Optimization suggestions** -- analyzes task distribution and battery patterns
- **Performance summaries** -- aggregates KPI data into a human-readable summary

---

## Security Architecture

### Authentication Flow

```
Login Request
    |
    v
POST /api/auth/login
    |
    |-- Validate email + password against user store
    |-- Generate JWT token (HS256, 24h expiry)
    |       Payload: { id, email, role, iat, exp }
    |-- Return token + user profile
    |
    v
Subsequent Requests
    |
    |-- Authorization: Bearer <token>
    |       |
    |       v
    |   auth.middleware.ts
    |       |-- Extract token from header
    |       |-- jwt.verify(token, JWT_SECRET)
    |       |-- Attach decoded user to req.user
    |       |-- Call next()
    |
    v
Protected Handler
```

### Role-Based Access Control (RBAC)

The `authorize()` middleware factory enforces role-based permissions:

```typescript
// Example: Only admins can access this route
router.delete('/robots/:id', authenticate, authorize('admin'), deleteRobot)

// Example: Admins and operators can manage tasks
router.post('/tasks', authenticate, authorize('admin', 'operator'), createTask)
```

| Role | Permissions |
|:-----|:------------|
| `admin` | Full access to all endpoints and features |
| `operator` | View data, create/manage tasks, send robot commands |
| `viewer` | Read-only access to all data |

### Security Middleware Stack

| Middleware | Purpose |
|:-----------|:--------|
| **Helmet** | Sets `X-Frame-Options`, `X-Content-Type-Options`, `X-XSS-Protection`, `Strict-Transport-Security`, and Content Security Policy headers |
| **CORS** | Restricts cross-origin requests to the configured frontend origin |
| **Rate Limiter** | Prevents brute-force attacks and API abuse (100 req/min/IP) |
| **Input Validation** | Validates required body fields before controller logic |
| **JWT Verification** | Stateless authentication with token expiry checking |

---

## Real-Time Communication

### Socket.io Architecture

```
Backend                              Frontend
  |                                     |
  | [Server: new Server(httpServer)]    |
  |                                     |
  |<---- connect ----------------------|
  | [auto-join 'fleet' room]           |
  |                                     |
  | Rooms:                              |
  |   'fleet'         -- all clients   |
  |   'robot:bot-01'  -- per-robot     |
  |   'robot:bot-02'                   |
  |   'robot:bot-03'                   |
  |                                     |
  | Broadcast targets:                  |
  |   io.to('fleet').emit(event, data) |
  |   io.to('robot:X').emit(...)       |
```

### Event Catalog

| Event | Direction | Frequency | Payload |
|:------|:----------|:----------|:--------|
| `robot:update` | Server to Client | On change | Full `Robot` object |
| `robot:position` | Server to Client | Every 2s | `{ robotId, position }` |
| `task:update` | Server to Client | On change | Full `Task` object |
| `task:created` | Server to Client | On creation | Full `Task` object |
| `alert:new` | Server to Client | On generation | Full `Alert` object |
| `fleet:status` | Server to Client | Every 2s | `{ robots, activeTasks, pendingTasks, onlineCount, healthScore }` |
| `metrics:update` | Server to Client | Every 10s | KPI snapshot |
| `join:fleet` | Client to Server | Once | -- |
| `join:robot` | Client to Server | On demand | `robotId: string` |
| `leave:robot` | Client to Server | On demand | `robotId: string` |

---

## Key Design Decisions

### 1. In-Memory Simulation Over External Database

**Decision:** Run the entire simulation in Node.js process memory instead of PostgreSQL/Redis.

**Rationale:** For a hackathon demo, zero-dependency setup is critical. The simulation engine generates all data internally, eliminating database setup, migrations, and seed scripts. The architecture supports database integration when needed -- TypeORM entities and configuration already exist.

### 2. Mock AI Fallback

**Decision:** Provide a fully functional AI Copilot without requiring a Gemini API key.

**Rationale:** External API keys introduce setup friction and rate limit risks during demos. The mock engine uses real fleet data to generate context-appropriate responses, ensuring the AI Copilot works out of the box.

### 3. Singleton Simulation Service

**Decision:** The simulation engine is a module-level singleton, not instantiated per-request.

**Rationale:** All connected clients must see the same fleet state. A singleton ensures consistency, and the event callback system allows the WebSocket handler to receive updates without polling.

### 4. Socket.io Over Raw WebSockets

**Decision:** Use Socket.io instead of the native WebSocket API.

**Rationale:** Socket.io provides rooms (for per-robot subscriptions), automatic reconnection, transport fallback (WebSocket to long-polling), and a higher-level event API. These features would require significant custom code with raw WebSockets.

### 5. JWT Stateless Auth Over Sessions

**Decision:** Use JWT tokens stored client-side instead of server-side sessions.

**Rationale:** Stateless auth requires no session store (Redis). The JWT contains all necessary user information (id, email, role) and is self-verifiable. This aligns with the no-external-dependencies philosophy.

### 6. Lazy Route Loading

**Decision:** All page components are loaded with `React.lazy()` and `Suspense`.

**Rationale:** Code splitting ensures the initial bundle only contains the login page and layout. Other pages load on-demand, reducing initial load time from ~800KB to ~200KB.

### 7. Unified Response Format

**Decision:** All API responses follow the `{ success, message, data }` envelope pattern.

**Rationale:** Consistent response shapes simplify frontend error handling. The frontend can always check `response.data.success` before processing, and error messages are always in `response.data.message`.
