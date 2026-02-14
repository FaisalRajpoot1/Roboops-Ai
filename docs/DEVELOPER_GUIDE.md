# RoboOps AI -- Developer Guide

Everything you need to set up your development environment, understand the codebase, and contribute to RoboOps AI.

---

## Table of Contents

- [Prerequisites](#prerequisites)
- [Repository Structure](#repository-structure)
- [Local Development Setup](#local-development-setup)
- [Frontend Architecture](#frontend-architecture)
  - [Technology Overview](#frontend-technology-overview)
  - [Routing](#routing)
  - [State Management (Redux)](#state-management-redux)
  - [Component Patterns](#component-patterns)
  - [Styling with Tailwind CSS](#styling-with-tailwind-css)
  - [WebSocket Integration](#websocket-integration)
  - [API Client](#api-client)
- [Backend Architecture](#backend-architecture)
  - [Technology Overview](#backend-technology-overview)
  - [Express Middleware Pipeline](#express-middleware-pipeline)
  - [Route and Controller Pattern](#route-and-controller-pattern)
  - [Simulation Engine](#simulation-engine)
  - [WebSocket Server](#websocket-server)
  - [AI Service](#ai-service)
  - [Authentication and Authorization](#authentication-and-authorization)
- [Adding New Features](#adding-new-features)
  - [Adding a New API Endpoint](#adding-a-new-api-endpoint)
  - [Adding a New Frontend Page](#adding-a-new-frontend-page)
  - [Adding a New WebSocket Event](#adding-a-new-websocket-event)
  - [Adding a New Redux Slice](#adding-a-new-redux-slice)
- [TypeScript Type Definitions](#typescript-type-definitions)
- [Code Style and Conventions](#code-style-and-conventions)
- [Testing Approach](#testing-approach)
- [Common Development Tasks](#common-development-tasks)
- [Debugging Tips](#debugging-tips)

---

## Prerequisites

| Tool | Version | Installation |
|:-----|:--------|:-------------|
| **Node.js** | 20 LTS or later | [nodejs.org](https://nodejs.org/) or via nvm |
| **npm** | 9+ (bundled with Node.js) | Included with Node.js |
| **Git** | 2.x | [git-scm.com](https://git-scm.com/) |
| **VS Code** (recommended) | Latest | [code.visualstudio.com](https://code.visualstudio.com/) |

**Recommended VS Code extensions:**

- ESLint
- Prettier
- TypeScript Importer
- Tailwind CSS IntelliSense
- ES7+ React/Redux/React-Native snippets
- Thunder Client (API testing)

> **No database or external services are required.** The simulation engine runs entirely in-memory.

---

## Repository Structure

```
roboops-ai/
|
|-- package.json                 # Root: dev/build scripts, concurrently
|-- BUILD_PLAN.md                # Build plan and timeline
|
|-- frontend/                    # React 19 SPA
|   |-- package.json             # Frontend dependencies
|   |-- vite.config.ts           # Vite config (proxy, aliases, plugins)
|   |-- tsconfig.json            # TypeScript strict mode
|   |-- index.html               # HTML shell
|   |-- src/
|   |   |-- main.tsx             # Bootstrap: Provider, BrowserRouter, StrictMode
|   |   |-- App.tsx              # Route definitions (lazy-loaded)
|   |   |-- index.css            # Tailwind directives, global styles
|   |   |-- components/          # UI components organized by feature
|   |   |-- pages/               # Route-level page components
|   |   |-- store/               # Redux Toolkit store and slices
|   |   |-- hooks/               # Custom React hooks
|   |   |-- services/            # API client (Axios), WebSocket service
|   |   |-- types/               # Shared TypeScript interfaces
|   |   |-- utils/               # Constants, formatters, helpers
|   |   |-- config/              # API base URL, app configuration
|   |   |-- lib/                 # Utility functions (cn, etc.)
|
|-- backend/                     # Node.js Express API
|   |-- package.json             # Backend dependencies
|   |-- tsconfig.json            # TypeScript config
|   |-- .env.example             # Environment variable template
|   |-- src/
|   |   |-- server.ts            # HTTP server entry + WebSocket init
|   |   |-- app.ts               # Express app (middleware, routes)
|   |   |-- routes/              # Route definitions (one file per resource)
|   |   |-- controllers/         # Request handlers (thin layer)
|   |   |-- services/            # Business logic
|   |   |   |-- simulation.service.ts  # Core simulation engine
|   |   |   |-- geminiAI.service.ts    # AI with mock fallback
|   |   |   |-- hospital.data.ts       # Hospital map data
|   |   |-- middleware/           # Express middleware
|   |   |-- websocket/           # Socket.io handler and events
|   |   |-- types/               # TypeScript type definitions
|   |   |-- config/              # Environment, logger config
|   |   |-- utils/               # Response helpers
|
|-- deployment/                  # Nginx, systemd, SSL configs
|-- docs/                        # Documentation (you are here)
|-- dev-notes/                   # Development notes and decisions
|-- tests/                       # Test suites
```

---

## Local Development Setup

### Step 1: Clone and Install

```bash
git clone https://github.com/your-username/roboops-ai.git
cd roboops-ai

# Install root dependencies
npm install

# Install frontend dependencies
cd frontend && npm install && cd ..

# Install backend dependencies
cd backend && npm install && cd ..
```

### Step 2: Configure Environment

```bash
cp backend/.env.example backend/.env
```

The default values work for local development. Optionally add a Gemini API key for real AI responses:

```ini
GEMINI_API_KEY=your-key-from-aistudio-google-com
```

### Step 3: Start Development Servers

```bash
# Start both frontend and backend with hot reload
npm run dev
```

This runs both servers concurrently:
- Frontend (Vite): http://localhost:5173 (with HMR)
- Backend (ts-node / nodemon): http://localhost:3001 (with auto-restart)

### Step 4: Verify Everything Works

1. Open http://localhost:5173
2. Log in with `admin@roboops.ai` / `admin123`
3. The dashboard should show live robot data updating every 2 seconds
4. Test the API: `curl http://localhost:3001/api/health`

### Available Scripts

**Root `package.json`:**

| Script | Command | Description |
|:-------|:--------|:------------|
| `npm run dev` | `concurrently "dev:frontend" "dev:backend"` | Start both servers |
| `npm run dev:frontend` | `cd frontend && npm run dev` | Start frontend only |
| `npm run dev:backend` | `cd backend && npm run dev` | Start backend only |
| `npm run build` | Build both | Production build |
| `npm run build:frontend` | `cd frontend && npm run build` | Build frontend |
| `npm run build:backend` | `cd backend && npm run build` | Compile backend TS |
| `npm run lint` | Lint both | Run ESLint on both codebases |

---

## Frontend Architecture

### Frontend Technology Overview

| Technology | Purpose |
|:-----------|:--------|
| React 19 | UI framework with concurrent features |
| TypeScript 5.9 | Static typing |
| Vite 7 | Dev server with HMR, production bundler |
| Tailwind CSS 4 | Utility-first styling |
| Shadcn/ui | Accessible UI component primitives |
| Redux Toolkit 2 | Global state management |
| React Router 7 | Client-side routing |
| Socket.io Client 4.8 | Real-time WebSocket connection |
| Three.js / R3F | 3D hospital map |
| Recharts 3 | Analytics charts |
| Axios 1.13 | HTTP client |

### Routing

Routes are defined in `frontend/src/App.tsx` using React Router 7. All page components are lazy-loaded with `React.lazy()` for code splitting.

```typescript
// App.tsx structure
<Routes>
  {/* Public routes */}
  <Route path="/login" element={<Login />} />
  <Route path="/register" element={<Register />} />

  {/* Protected routes (require JWT) */}
  <Route element={<ProtectedRoute />}>
    <Route element={<MainLayout />}>
      <Route path="/" element={<Dashboard />} />
      <Route path="/tasks" element={<Tasks />} />
      <Route path="/analytics" element={<Analytics />} />
      <Route path="/ai-copilot" element={<AICopilot />} />
      <Route path="/alerts" element={<Alerts />} />
      <Route path="/logs" element={<Logs />} />
      <Route path="/settings" element={<Settings />} />
    </Route>
  </Route>
</Routes>
```

**Adding a new route:**
1. Create a page component in `frontend/src/pages/`
2. Add a lazy import in `App.tsx`
3. Add a `<Route>` entry inside the appropriate parent
4. Add a navigation link in `frontend/src/components/layout/Sidebar.tsx`

### State Management (Redux)

The Redux store is configured in `frontend/src/store/index.ts`. Typed hooks are provided in `frontend/src/store/hooks.ts`.

**Store structure:**

```
store/
|-- index.ts          # configureStore({ reducer: { robots, tasks, ... } })
|-- hooks.ts          # useAppSelector, useAppDispatch (typed hooks)
|-- slices/
    |-- robotsSlice.ts     # Robot[], selectedRobot, loading
    |-- tasksSlice.ts       # Task[], filters, pagination
    |-- analyticsSlice.ts   # KPI data, chart data
    |-- alertsSlice.ts      # Alert[], filters, unread count
    |-- logsSlice.ts        # LogEntry[], filters
    |-- uiSlice.ts          # Theme, sidebar state, notifications
```

**Using Redux in components:**

```typescript
import { useAppSelector, useAppDispatch } from '@/store/hooks'
import { fetchRobots } from '@/store/slices/robotsSlice'

function MyComponent() {
  const dispatch = useAppDispatch()
  const robots = useAppSelector((state) => state.robots.data)
  const loading = useAppSelector((state) => state.robots.loading)

  useEffect(() => {
    dispatch(fetchRobots())
  }, [dispatch])

  // render...
}
```

### Component Patterns

**Feature-based organization:**
Components are organized by feature area, not by type:

```
components/
|-- dashboard/     # All dashboard-related components
|-- tasks/         # All task management components
|-- analytics/     # All analytics components
|-- ai-copilot/    # AI chat interface components
|-- alerts/        # Alert feed components
|-- logs/          # Log viewer components
|-- layout/        # Header, Sidebar, MainLayout
|-- auth/          # ProtectedRoute, login forms
|-- common/        # Shared: ErrorBoundary, LoadingSpinner, Toast
```

**Component conventions:**
- One component per file
- Named exports preferred (except page components which use default export for lazy loading)
- Props interfaces defined at the top of the file
- Hooks extracted to `hooks/` when logic is reusable

**Example component structure:**

```typescript
// frontend/src/components/tasks/TaskCard.tsx
import { type Task } from '@/types'
import { PriorityBadge } from './PriorityBadge'

interface TaskCardProps {
  task: Task
  onSelect: (taskId: string) => void
}

export function TaskCard({ task, onSelect }: TaskCardProps) {
  return (
    <div className="rounded-lg border p-4" onClick={() => onSelect(task.id)}>
      <h3>{task.type}</h3>
      <PriorityBadge priority={task.priority} />
      <p>{task.pickupLocation} → {task.deliveryLocation}</p>
    </div>
  )
}
```

### Styling with Tailwind CSS

The project uses Tailwind CSS 4 with the Shadcn/ui component library.

**Key files:**
- `frontend/src/index.css` -- Tailwind directives and global styles
- `frontend/src/lib/utils.ts` -- `cn()` helper for conditional class merging

**Using `cn()` for conditional classes:**

```typescript
import { cn } from '@/lib/utils'

<div className={cn(
  'rounded-lg border p-4',
  isActive && 'border-primary bg-primary/10',
  isError && 'border-destructive'
)} />
```

**Shadcn/ui components:** Located in `frontend/src/components/ui/`. These are owned components (not node_modules) that can be freely modified. They are based on Radix UI primitives.

### WebSocket Integration

The WebSocket connection is managed in `frontend/src/services/websocket.ts` using Socket.io Client.

**Pattern:** A custom hook connects to the WebSocket and dispatches Redux actions for incoming events:

```typescript
// Example usage in a component or hook
import { io } from 'socket.io-client'

const socket = io('http://localhost:3001', {
  transports: ['websocket', 'polling'],
})

// Listen for robot updates
socket.on('robot:update', (robot) => {
  dispatch(updateRobot(robot))
})

// Listen for new alerts
socket.on('alert:new', (alert) => {
  dispatch(addAlert(alert))
})

// Listen for fleet status (every 2s)
socket.on('fleet:status', (status) => {
  dispatch(setFleetStatus(status))
})
```

### API Client

The Axios HTTP client is configured in `frontend/src/services/api.ts`.

**Features:**
- Base URL from config (`http://localhost:3001/api`)
- Automatic JWT token attachment via request interceptor
- Response error handling and token expiry detection

**Example usage:**

```typescript
import api from '@/services/api'

// GET request
const response = await api.get('/robots')
const robots = response.data.data  // .data.data because of the envelope

// POST request
const response = await api.post('/tasks', {
  type: 'medication',
  priority: 'urgent',
  pickupLocation: 'Pharmacy',
  deliveryLocation: 'Room 105',
})
```

---

## Backend Architecture

### Backend Technology Overview

| Technology | Purpose |
|:-----------|:--------|
| Node.js 20 | JavaScript runtime |
| Express 4.21 | Web framework |
| TypeScript 5.5 | Static typing |
| Socket.io 4.7 | WebSocket server |
| Winston 3.14 | Structured logging |
| jsonwebtoken 9 | JWT authentication |
| Helmet 7 | Security headers |
| express-rate-limit 7 | Rate limiting |
| Google Generative AI 0.21 | Gemini API SDK |

### Express Middleware Pipeline

Defined in `backend/src/app.ts`:

```typescript
// Execution order (top to bottom)
app.use(helmet())                    // 1. Security headers
app.use(cors({ ... }))              // 2. CORS
app.use(compression())              // 3. Gzip compression
app.use(express.json({ ... }))      // 4. JSON body parser
app.use(express.urlencoded({ ... })) // 5. URL-encoded parser
app.use(requestLogger)              // 6. Request logging
app.use('/api', routes)             // 7. API routes
app.use(errorHandler)               // 8. Error handler (last)
```

### Route and Controller Pattern

**Routes** (`backend/src/routes/`) define URL patterns and middleware chains.
**Controllers** (`backend/src/controllers/`) handle requests -- they are thin wrappers that:
1. Extract and validate input
2. Call the simulation service
3. Return formatted responses

**Example route file:**

```typescript
// backend/src/routes/robots.routes.ts
import { Router } from 'express'
import { getAllRobots, getRobotById, updateRobot } from '../controllers/robots.controller'

const router = Router()

router.get('/', getAllRobots)
router.get('/:id', getRobotById)
router.put('/:id', updateRobot)

export default router
```

**Example controller:**

```typescript
// backend/src/controllers/robots.controller.ts
import { Request, Response } from 'express'
import { simulation } from '../services/simulation.service'
import { successResponse, errorResponse } from '../utils/responses'

export const getAllRobots = (_req: Request, res: Response): void => {
  try {
    const robots = simulation.getRobots()
    res.json(successResponse(robots, 'Robots retrieved successfully'))
  } catch (err) {
    res.status(500).json(errorResponse('Failed to retrieve robots', 500))
  }
}
```

**Route registration** happens in `backend/src/routes/index.ts`:

```typescript
const router = Router()
router.use('/health', healthRoutes)
router.use('/robots', robotsRoutes)
router.use('/tasks', tasksRoutes)
// ... etc.
export default router
```

This is mounted as `/api` in `app.ts`, so `/robots` becomes `/api/robots`.

### Simulation Engine

The simulation engine (`backend/src/services/simulation.service.ts`) is the heart of the system. It is a singleton that:

- Maintains all fleet state in memory (robots, tasks, alerts, logs)
- Ticks every 2 seconds to advance the simulation
- Exposes a public API called by controllers
- Emits events consumed by the WebSocket handler

**Key methods:**

| Method | Description |
|:-------|:------------|
| `start()` / `stop()` | Start/stop the tick loop |
| `getRobots()` / `getRobot(id)` | Read robot state |
| `updateRobot(id, fields)` | Manual robot override |
| `getTasks(filters?)` / `getTask(id)` | Read task state |
| `createTask(payload)` | Create a new task |
| `cancelTask(id)` | Cancel a task |
| `getAlerts(filters?)` | Read alerts |
| `acknowledgeAlert(id)` | Mark alert as acknowledged |
| `getLogs(filters?)` | Read log entries |
| `getKPIs()` | Get KPI data for analytics |
| `getChartData()` | Get chart data for analytics |
| `onUpdate(callback)` | Register event listener |

**Tick cycle operations:**

```
tick() {
  1. Move robots toward their task destinations
  2. Drain battery for active robots, charge for docked robots
  3. Advance progress for active tasks
  4. Roll for random failures (0.5% chance per tick)
  5. Roll for random warnings (2% chance per tick)
  6. Auto-generate new tasks (every ~20 seconds)
  7. Auto-assign pending tasks to idle robots
  8. Generate log entries for events
  9. Emit WebSocket events (robot:update, task:update, etc.)
}
```

### WebSocket Server

Defined in `backend/src/websocket/handler.ts`.

**Initialization:** The WebSocket server is created alongside the HTTP server in `server.ts`:

```typescript
const httpServer = createServer(app)
const io = initWebSocket(httpServer)
```

**Rooms:**
- `fleet` -- All clients auto-join this room on connect
- `robot:<id>` -- Per-robot rooms for focused subscriptions

**Broadcasting functions:**

```typescript
broadcastRobotUpdate(robot)      // io.to('fleet').emit('robot:update', robot)
broadcastTaskUpdate(task)        // io.to('fleet').emit('task:update', task)
broadcastTaskCreated(task)       // io.to('fleet').emit('task:created', task)
broadcastAlert(alert)            // io.to('fleet').emit('alert:new', alert)
broadcastFleetStatus(data)       // io.to('fleet').emit('fleet:status', data)
broadcastMetrics(metrics)        // io.to('fleet').emit('metrics:update', metrics)
```

**Event names** are defined as constants in `backend/src/websocket/events.ts`.

### AI Service

The Gemini AI service (`backend/src/services/geminiAI.service.ts`) has two modes:

1. **Gemini mode** (when `GEMINI_API_KEY` is set): Sends requests to Google Gemini 2.0 Flash with fleet context
2. **Mock mode** (when no API key): Generates responses using pattern matching and real fleet data

**Adding a new mock response pattern:**
Edit the mock engine in `geminiAI.service.ts` to add new question-pattern-to-response mappings.

### Authentication and Authorization

**JWT flow:**
1. User logs in via `POST /api/auth/login`
2. Backend validates credentials, generates JWT token
3. Frontend stores token (localStorage/memory)
4. Frontend attaches token to API requests: `Authorization: Bearer <token>`
5. Protected routes use `authenticate` middleware to verify the token
6. Role-based routes add `authorize('admin', 'operator')` middleware

**Adding a protected route:**

```typescript
import { authenticate, authorize } from '../middleware/auth.middleware'

// Only authenticated users
router.get('/profile', authenticate, getProfile)

// Only admins
router.delete('/robots/:id', authenticate, authorize('admin'), deleteRobot)

// Admins and operators
router.post('/tasks', authenticate, authorize('admin', 'operator'), createTask)
```

---

## Adding New Features

### Adding a New API Endpoint

**Example:** Add a `GET /api/robots/:id/history` endpoint that returns a robot's task history.

**Step 1: Add the controller function** in `backend/src/controllers/robots.controller.ts`:

```typescript
export const getRobotHistory = (req: Request, res: Response): void => {
  try {
    const { id } = req.params
    const robot = simulation.getRobot(id)

    if (!robot) {
      res.status(404).json(errorResponse(`Robot '${id}' not found`, 404))
      return
    }

    const tasks = simulation.getTasks({ robotId: id })
    res.json(successResponse(tasks, 'Robot history retrieved'))
  } catch (err) {
    res.status(500).json(errorResponse('Failed to retrieve robot history', 500))
  }
}
```

**Step 2: Add the route** in `backend/src/routes/robots.routes.ts`:

```typescript
import { getRobotHistory } from '../controllers/robots.controller'

router.get('/:id/history', getRobotHistory)
```

**Step 3: Test the endpoint:**

```bash
curl http://localhost:3001/api/robots/bot-01/history
```

### Adding a New Frontend Page

**Example:** Add a `/reports` page.

**Step 1: Create the page component** in `frontend/src/pages/Reports.tsx`:

```typescript
export default function Reports() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Reports</h1>
      <p>Report content here...</p>
    </div>
  )
}
```

**Step 2: Add the route** in `frontend/src/App.tsx`:

```typescript
const Reports = lazy(() => import('@/pages/Reports'))

// Inside the ProtectedRoute > MainLayout route group:
<Route path="/reports" element={
  <Suspense fallback={<PageLoader />}>
    <Reports />
  </Suspense>
} />
```

**Step 3: Add sidebar navigation** in `frontend/src/components/layout/Sidebar.tsx`:

Add a new entry to the navigation items array:

```typescript
{ icon: FileText, label: 'Reports', path: '/reports' }
```

### Adding a New WebSocket Event

**Step 1: Define the event name** in `backend/src/websocket/events.ts`:

```typescript
export const WS_EVENTS = {
  // ... existing events
  ROBOT_MAINTENANCE: 'robot:maintenance',
} as const
```

**Step 2: Add a broadcast function** in `backend/src/websocket/handler.ts`:

```typescript
export function broadcastMaintenanceAlert(data: unknown): void {
  if (!io) return
  io.to('fleet').emit(WS_EVENTS.ROBOT_MAINTENANCE, data)
}
```

**Step 3: Emit from the simulation engine** when appropriate:

```typescript
this.emit('robot:maintenance', { robotId, reason, timestamp })
```

**Step 4: Register the event bridge** in `backend/src/server.ts`:

```typescript
case 'robot:maintenance':
  broadcastMaintenanceAlert(data)
  break
```

**Step 5: Listen on the frontend** in your WebSocket hook/service:

```typescript
socket.on('robot:maintenance', (data) => {
  dispatch(addMaintenanceAlert(data))
})
```

### Adding a New Redux Slice

**Step 1: Create the slice** in `frontend/src/store/slices/reportsSlice.ts`:

```typescript
import { createSlice, createAsyncThunk } from '@reduxjs/toolkit'
import api from '@/services/api'

interface ReportsState {
  data: Report[]
  loading: boolean
  error: string | null
}

const initialState: ReportsState = {
  data: [],
  loading: false,
  error: null,
}

export const fetchReports = createAsyncThunk(
  'reports/fetchAll',
  async () => {
    const response = await api.get('/reports')
    return response.data.data
  }
)

const reportsSlice = createSlice({
  name: 'reports',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchReports.pending, (state) => {
        state.loading = true
      })
      .addCase(fetchReports.fulfilled, (state, action) => {
        state.loading = false
        state.data = action.payload
      })
      .addCase(fetchReports.rejected, (state, action) => {
        state.loading = false
        state.error = action.error.message ?? 'Failed to fetch reports'
      })
  },
})

export default reportsSlice.reducer
```

**Step 2: Register in the store** in `frontend/src/store/index.ts`:

```typescript
import reportsReducer from './slices/reportsSlice'

export const store = configureStore({
  reducer: {
    // ... existing slices
    reports: reportsReducer,
  },
})
```

---

## TypeScript Type Definitions

### Backend Types

Located in `backend/src/types/`:

| File | Exports |
|:-----|:--------|
| `robot.types.ts` | `Robot`, `RobotStatus`, `Position`, `SensorData`, `RobotUpdate` |
| `task.types.ts` | `Task`, `TaskStatus`, `TaskType`, `TaskPriority`, `CreateTaskPayload` |
| `api.types.ts` | `ApiResponse`, `PaginatedResponse`, `AuthenticatedRequest`, `Alert`, `AlertSeverity` |
| `ai.types.ts` | `AIChatResponse`, `ChatMessage`, `ProactiveSuggestion` |
| `simulation.types.ts` | `LogEntry`, `KPIData`, `ChartData`, `SimulationCallback`, `SimulationState` |

### Frontend Types

Located in `frontend/src/types/`. These mirror the backend types and define the data shapes received from the API.

**Key enumerations:**

```typescript
// Robot statuses
type RobotStatus = 'active' | 'idle' | 'charging' | 'error' | 'offline'

// Task statuses
type TaskStatus = 'pending' | 'assigned' | 'in_progress' | 'completed' | 'failed' | 'cancelled'

// Task types
type TaskType = 'medication' | 'lab_sample' | 'supplies' | 'equipment'

// Task priorities
type TaskPriority = 'low' | 'medium' | 'high' | 'urgent'

// Alert severities
type AlertSeverity = 'critical' | 'warning' | 'info'

// Log levels
type LogLevel = 'ERROR' | 'WARN' | 'INFO' | 'DEBUG'
```

---

## Code Style and Conventions

### General

- **Language:** TypeScript everywhere (frontend and backend)
- **Strict mode:** Both `tsconfig.json` files use `strict: true`
- **Indentation:** 2 spaces
- **Quotes:** Single quotes
- **Semicolons:** None (no semicolons, per project ESLint config)
- **Trailing commas:** ES5 style (trailing comma in arrays and objects)
- **Line length:** No strict limit, but aim for readability (~100-120 chars)

### Naming Conventions

| Item | Convention | Example |
|:-----|:-----------|:--------|
| Files (components) | PascalCase | `RobotCard.tsx`, `TaskCreator.tsx` |
| Files (utilities) | camelCase | `formatDate.ts`, `responses.ts` |
| Files (types) | camelCase with `.types` suffix | `robot.types.ts`, `task.types.ts` |
| Files (routes) | camelCase with `.routes` suffix | `robots.routes.ts` |
| Files (controllers) | camelCase with `.controller` suffix | `robots.controller.ts` |
| Files (middleware) | camelCase with `.middleware` suffix | `auth.middleware.ts` |
| Files (services) | camelCase with `.service` suffix | `simulation.service.ts` |
| Files (slices) | camelCase with `Slice` suffix | `robotsSlice.ts` |
| Components | PascalCase | `function FleetOverview()` |
| Functions | camelCase | `getAllRobots`, `formatBatteryLevel` |
| Variables | camelCase | `const taskList`, `let isLoading` |
| Constants | UPPER_SNAKE_CASE | `const TICK_INTERVAL_MS = 2000` |
| Types/Interfaces | PascalCase | `interface Robot`, `type TaskStatus` |
| Enums | PascalCase | `enum Priority { Low, High }` |
| CSS classes | Tailwind utilities | `className="flex items-center gap-2"` |

### Import Order

Follow this import order (ESLint enforces this):

```typescript
// 1. Node built-ins
import { createServer } from 'http'

// 2. External packages
import express from 'express'
import { useEffect, useState } from 'react'

// 3. Internal aliases (@/ paths)
import { useAppSelector } from '@/store/hooks'
import { RobotCard } from '@/components/dashboard/RobotCard'

// 4. Relative imports
import { formatDate } from '../utils/formatDate'

// 5. Type-only imports
import type { Robot } from '@/types'
```

### API Response Pattern

All API responses use the standard envelope:

```typescript
// Success
res.json(successResponse(data, 'Message'))
// → { success: true, message: 'Message', data: ... }

// Error
res.status(400).json(errorResponse('Error message', 400))
// → { success: false, message: 'Error message', statusCode: 400 }
```

---

## Testing Approach

### Current State

The project is structured for testing but tests are pending due to the hackathon timeline.

### Recommended Testing Strategy

**Backend:**
- **Unit tests:** Test controllers and services in isolation using Jest
- **Integration tests:** Test API endpoints with Supertest
- **Mock the simulation:** Replace `simulation` import with a mock for controller tests

```typescript
// Example: testing the robots controller
import request from 'supertest'
import { app } from '../src/app'

describe('GET /api/robots', () => {
  it('returns all robots', async () => {
    const response = await request(app).get('/api/robots')
    expect(response.status).toBe(200)
    expect(response.body.success).toBe(true)
    expect(response.body.data).toHaveLength(3)
  })
})
```

**Frontend:**
- **Component tests:** Use React Testing Library to test component rendering
- **Store tests:** Test Redux slices with plain reducer calls
- **Hook tests:** Use `renderHook` from Testing Library

### Test File Naming

```
backend/tests/controllers/robots.controller.test.ts
backend/tests/services/simulation.service.test.ts
frontend/src/components/dashboard/__tests__/RobotCard.test.tsx
frontend/src/store/slices/__tests__/robotsSlice.test.ts
```

---

## Common Development Tasks

### Updating the Hospital Map

Edit `backend/src/services/hospital.data.ts` to add or modify hospital locations. Update the position coordinates and distance calculations.

### Changing the Simulation Speed

In `backend/src/services/simulation.service.ts`, modify the constants:

```typescript
const TICK_INTERVAL_MS = 2000      // Simulation tick rate (ms)
const BATTERY_DRAIN_PER_TICK = 0.03 // Battery drain per tick
const BATTERY_CHARGE_PER_TICK = 0.17 // Battery charge per tick
```

### Adding a New Robot

In the simulation service, add a new robot to the initial state array with:
- Unique `id` (e.g., `bot-04`)
- Name
- Starting position, battery level, and status

Update the hospital map if new locations are needed.

### Modifying the Auto-Assignment Algorithm

In `simulation.service.ts`, find the task assignment logic and adjust the weights:

```typescript
// Current weights
Score = (Proximity * 0.40) + (Battery * 0.30) + (Performance * 0.30)
```

### Adding a New Alert Type

1. Add the alert message to the appropriate array in `simulation.service.ts` (`WARNING_MESSAGES` or `FAILURE_MESSAGES`)
2. Add any new severity handling in the simulation tick logic
3. Update the frontend `AlertCard` component if new visual treatment is needed

### Regenerating the Frontend Build

```bash
cd frontend && npm run build
```

The output goes to `frontend/dist/`, which is served by Nginx in production.

---

## Debugging Tips

### Backend Debugging

**View all logs:**
The Winston logger outputs structured JSON to the console in development mode.

**Test individual endpoints:**
```bash
# Health check
curl http://localhost:3001/api/health | jq .

# Robots
curl http://localhost:3001/api/robots | jq .

# Create a task
curl -X POST http://localhost:3001/api/tasks \
  -H "Content-Type: application/json" \
  -d '{"type":"medication","priority":"high","pickupLocation":"Pharmacy","deliveryLocation":"Room 105"}' | jq .
```

**WebSocket debugging:**
Use the browser developer tools (Network tab, WS filter) to inspect Socket.io frames. Or use the `wscat` CLI:

```bash
npx wscat -c ws://localhost:3001/socket.io/?EIO=4&transport=websocket
```

### Frontend Debugging

**Redux DevTools:** Install the [Redux DevTools browser extension](https://github.com/reduxjs/redux-devtools) to inspect state, actions, and time-travel debugging.

**React DevTools:** Install the [React Developer Tools browser extension](https://react.dev/learn/react-developer-tools) to inspect the component tree, props, and hooks.

**Network tab:** Use the browser's Network tab to inspect API requests, responses, and timing.

**Vite HMR:** If Hot Module Replacement stops working, try restarting the Vite dev server. Check for TypeScript compilation errors in the terminal.

### Common Pitfalls

1. **Port conflicts:** If port 3001 or 5173 is already in use, kill the existing process or change the port in the configuration
2. **CORS errors:** Ensure `CORS_ORIGIN` in `backend/.env` matches the frontend URL exactly
3. **TypeScript errors:** Run `npx tsc --noEmit` in the frontend or backend directory to check for type errors without building
4. **Import alias issues:** The `@/` alias maps to `frontend/src/` -- ensure your IDE recognizes this (VS Code reads from `tsconfig.json`)
5. **Stale data after restart:** The simulation engine resets all data on restart. This is expected behavior for the in-memory architecture.
