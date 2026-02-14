# RoboOps AI -- REST API Documentation

Comprehensive reference for all REST API endpoints and WebSocket events.

**Version:** 1.0.0
**Base URL:** `http://localhost:3001/api`
**Protocol:** HTTP/1.1, WebSocket (Socket.io)

---

## Table of Contents

- [Overview](#overview)
- [Authentication](#authentication)
- [Response Format](#response-format)
- [Error Handling](#error-handling)
- [Endpoints](#endpoints)
  - [Auth](#auth)
  - [Robots](#robots)
  - [Tasks](#tasks)
  - [Analytics](#analytics)
  - [AI Copilot](#ai-copilot)
  - [Alerts](#alerts)
  - [Logs](#logs)
  - [Health](#health)
- [WebSocket Events](#websocket-events)
- [Rate Limiting](#rate-limiting)

---

## Overview

The RoboOps AI API is a RESTful JSON API served by an Express.js backend. All endpoints are prefixed with `/api`. The API uses JWT Bearer tokens for authentication on protected routes, and Socket.io for real-time bidirectional communication.

| Property | Value |
|:---------|:------|
| Base URL (dev) | `http://localhost:3001/api` |
| Base URL (prod) | `https://your-domain.com/api` |
| Content-Type | `application/json` |
| Auth Scheme | Bearer Token (JWT) |
| WebSocket URL | `http://localhost:3001` (Socket.io) |

---

## Authentication

Protected endpoints require a JWT token in the `Authorization` header.

**Header format:**

```
Authorization: Bearer <token>
```

Tokens are obtained via the `POST /api/auth/login` or `POST /api/auth/register` endpoints. The default token expiry is 24 hours (configurable via the `JWT_EXPIRES_IN` environment variable).

**Demo accounts:**

| Role | Email | Password |
|:-----|:------|:---------|
| Admin | `admin@roboops.ai` | `admin123` |
| Operator | `operator@roboops.ai` | `operator123` |
| Viewer | `viewer@roboops.ai` | `viewer123` |

**Role permissions:**

| Role | Description |
|:-----|:------------|
| `admin` | Full access to all features and endpoints |
| `operator` | View dashboard, manage tasks, view analytics |
| `viewer` | Read-only access to all data |

---

## Response Format

### Success Response

All successful responses follow this structure:

```json
{
  "success": true,
  "message": "Descriptive success message",
  "data": { ... }
}
```

### Paginated Response

Endpoints that return lists include pagination metadata:

```json
{
  "success": true,
  "message": "Items retrieved successfully",
  "data": [ ... ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 54,
    "totalPages": 3
  }
}
```

For logs, offset-based pagination is used:

```json
{
  "success": true,
  "message": "Logs retrieved successfully",
  "data": [ ... ],
  "pagination": {
    "offset": 0,
    "limit": 100,
    "total": 412,
    "hasMore": true
  }
}
```

### Error Response

```json
{
  "success": false,
  "message": "Descriptive error message",
  "statusCode": 400
}
```

---

## Error Handling

| Status Code | Meaning |
|:------------|:--------|
| `400` | Bad Request -- missing or invalid parameters |
| `401` | Unauthorized -- missing, invalid, or expired JWT token |
| `403` | Forbidden -- insufficient role permissions |
| `404` | Not Found -- resource does not exist |
| `409` | Conflict -- resource already exists (e.g., duplicate email) |
| `429` | Too Many Requests -- rate limit exceeded |
| `500` | Internal Server Error -- unexpected server failure |

---

## Endpoints

### Auth

Authentication endpoints for login, registration, and profile retrieval.

---

#### POST /api/auth/login

Authenticate with email and password. Returns a JWT token.

**Authentication:** None

**Request Body:**

| Field | Type | Required | Description |
|:------|:-----|:---------|:------------|
| `email` | string | Yes | User email address |
| `password` | string | Yes | User password |

**Example Request:**

```bash
curl -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@roboops.ai",
    "password": "admin123"
  }'
```

**Success Response (200):**

```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "user": {
      "id": "user-1",
      "email": "admin@roboops.ai",
      "name": "Admin User",
      "role": "admin"
    },
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

**Error Responses:**

| Status | Message |
|:-------|:--------|
| 400 | `Email and password are required` |
| 401 | `Invalid email or password` |

---

#### POST /api/auth/register

Register a new user account. New users default to the `viewer` role.

**Authentication:** None

**Request Body:**

| Field | Type | Required | Description |
|:------|:-----|:---------|:------------|
| `email` | string | Yes | User email address |
| `password` | string | Yes | User password |
| `name` | string | Yes | Display name |

**Example Request:**

```bash
curl -X POST http://localhost:3001/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "newuser@hospital.org",
    "password": "securepass123",
    "name": "New User"
  }'
```

**Success Response (201):**

```json
{
  "success": true,
  "message": "Registration successful",
  "data": {
    "user": {
      "id": "user-1707600000000",
      "email": "newuser@hospital.org",
      "name": "New User",
      "role": "viewer"
    },
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
  }
}
```

**Error Responses:**

| Status | Message |
|:-------|:--------|
| 400 | `Email, password, and name are required` |
| 409 | `A user with this email already exists` |

---

#### GET /api/auth/profile

Retrieve the authenticated user's profile.

**Authentication:** Required (Bearer token)

**Example Request:**

```bash
curl http://localhost:3001/api/auth/profile \
  -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIs..."
```

**Success Response (200):**

```json
{
  "success": true,
  "message": "Profile retrieved successfully",
  "data": {
    "id": "user-1",
    "email": "admin@roboops.ai",
    "name": "Admin User",
    "role": "admin"
  }
}
```

**Error Responses:**

| Status | Message |
|:-------|:--------|
| 401 | `Authorization header is required` |
| 401 | `Token has expired` |
| 401 | `Invalid token` |
| 404 | `User not found` |

---

### Robots

Endpoints for querying and controlling the robot fleet.

---

#### GET /api/robots

Retrieve all robots with their current status, position, battery level, and sensor data.

**Authentication:** None (public for demo)

**Example Request:**

```bash
curl http://localhost:3001/api/robots
```

**Success Response (200):**

```json
{
  "success": true,
  "message": "Robots retrieved successfully",
  "data": [
    {
      "id": "bot-01",
      "name": "Atlas",
      "status": "active",
      "battery": 78.5,
      "position": { "x": 12.4, "y": 8.2, "z": 0 },
      "currentTask": "task-abc123",
      "currentTaskName": "Medication Delivery",
      "speed": 0.35,
      "location": "Corridor A",
      "lastSeen": "2026-02-12T14:30:00.000Z",
      "sensorData": {
        "lidar": { "ranges": [2.5, 3.1, 1.8], "angleMin": -3.14, "angleMax": 3.14 },
        "battery": { "level": 78.5, "voltage": 24.1, "isCharging": false, "estimatedRuntime": 156 },
        "odometry": {
          "position": { "x": 12.4, "y": 8.2, "z": 0 },
          "orientation": { "x": 0, "y": 0, "z": 0.38, "w": 0.92 },
          "linearVelocity": 0.35,
          "angularVelocity": 0.01
        },
        "camera": { "imageUrl": null, "lastCapture": null }
      },
      "successRate": 94.2,
      "totalTasksCompleted": 47,
      "maintenanceRequired": false,
      "chargeCycles": 12
    }
  ]
}
```

---

#### GET /api/robots/:id

Retrieve detailed information for a single robot.

**Authentication:** None

**Path Parameters:**

| Parameter | Type | Description |
|:----------|:-----|:------------|
| `id` | string | Robot ID (e.g., `bot-01`, `bot-02`, `bot-03`) |

**Example Request:**

```bash
curl http://localhost:3001/api/robots/bot-01
```

**Success Response (200):**

```json
{
  "success": true,
  "message": "Robot retrieved successfully",
  "data": {
    "id": "bot-01",
    "name": "Atlas",
    "status": "active",
    "battery": 78.5,
    "position": { "x": 12.4, "y": 8.2, "z": 0 },
    "currentTask": "task-abc123",
    "currentTaskName": "Medication Delivery",
    "speed": 0.35,
    "location": "Corridor A",
    "lastSeen": "2026-02-12T14:30:00.000Z",
    "sensorData": { ... },
    "successRate": 94.2,
    "totalTasksCompleted": 47,
    "maintenanceRequired": false,
    "chargeCycles": 12
  }
}
```

**Error Responses:**

| Status | Message |
|:-------|:--------|
| 404 | `Robot with id 'bot-99' not found` |

---

#### PUT /api/robots/:id

Update a robot's status or properties (manual override).

**Authentication:** None

**Path Parameters:**

| Parameter | Type | Description |
|:----------|:-----|:------------|
| `id` | string | Robot ID |

**Allowed Fields:**

| Field | Type | Description |
|:------|:-----|:------------|
| `status` | string | `active`, `idle`, `charging`, `error`, `offline` |
| `battery` | number | Battery percentage (0-100) |
| `position` | object | `{ x, y, z }` coordinates |
| `speed` | number | Speed in m/s |
| `location` | string | Named location |
| `currentTask` | string or null | Task ID |
| `currentTaskName` | string or null | Task display name |

**Example Request:**

```bash
curl -X PUT http://localhost:3001/api/robots/bot-01 \
  -H "Content-Type: application/json" \
  -d '{
    "status": "idle",
    "speed": 0
  }'
```

**Success Response (200):**

```json
{
  "success": true,
  "message": "Robot updated successfully",
  "data": { ... }
}
```

**Error Responses:**

| Status | Message |
|:-------|:--------|
| 400 | `No valid fields provided for update` |
| 404 | `Robot with id 'bot-99' not found` |

---

#### POST /api/robots/:id/command

Send a command to a robot. Unified endpoint for start, stop, pause, resume, and return to charge.

**Authentication:** None

**Path Parameters:**

| Parameter | Type | Description |
|:----------|:-----|:------------|
| `id` | string | Robot ID |

**Request Body:**

| Field | Type | Required | Description |
|:------|:-----|:---------|:------------|
| `command` | string | Yes | One of: `start`, `stop`, `pause`, `resume`, `return_to_charge` |

**Example Request:**

```bash
curl -X POST http://localhost:3001/api/robots/bot-01/command \
  -H "Content-Type: application/json" \
  -d '{ "command": "return_to_charge" }'
```

**Success Response (200):**

```json
{
  "success": true,
  "message": "Command 'return_to_charge' executed successfully",
  "data": { ... }
}
```

**Error Responses:**

| Status | Message |
|:-------|:--------|
| 400 | `Command is required` |
| 400 | `Unknown command: xyz` |
| 404 | `Robot with id 'bot-99' not found` |

---

#### POST /api/robots/:id/charge

Send a robot to the nearest charging station.

**Authentication:** None

**Path Parameters:**

| Parameter | Type | Description |
|:----------|:-----|:------------|
| `id` | string | Robot ID |

**Example Request:**

```bash
curl -X POST http://localhost:3001/api/robots/bot-02/charge
```

**Success Response (200):**

```json
{
  "success": true,
  "message": "Robot sent to charging station",
  "data": { ... }
}
```

**Error Responses:**

| Status | Message |
|:-------|:--------|
| 400 | `Robot is already charging` |
| 404 | `Robot with id 'bot-99' not found` |

---

#### POST /api/robots/:id/stop

Emergency stop a robot. Cancels the robot's current task and sets status to idle.

**Authentication:** None

**Path Parameters:**

| Parameter | Type | Description |
|:----------|:-----|:------------|
| `id` | string | Robot ID |

**Example Request:**

```bash
curl -X POST http://localhost:3001/api/robots/bot-01/stop
```

**Success Response (200):**

```json
{
  "success": true,
  "message": "Emergency stop executed successfully",
  "data": { ... }
}
```

**Error Responses:**

| Status | Message |
|:-------|:--------|
| 404 | `Robot with id 'bot-99' not found` |

---

### Tasks

Endpoints for creating, listing, and managing delivery tasks.

---

#### GET /api/tasks

Retrieve all tasks with optional filters and pagination.

**Authentication:** None

**Query Parameters:**

| Parameter | Type | Default | Description |
|:----------|:-----|:--------|:------------|
| `status` | string | -- | Filter by status: `pending`, `assigned`, `in_progress`, `completed`, `failed`, `cancelled` |
| `priority` | string | -- | Filter by priority: `low`, `medium`, `high`, `urgent` |
| `robotId` | string | -- | Filter by assigned robot ID |
| `search` | string | -- | Search keyword in task fields |
| `dateFrom` | string | -- | Filter tasks created after this date (ISO 8601) |
| `dateTo` | string | -- | Filter tasks created before this date (ISO 8601) |
| `page` | number | `1` | Page number |
| `limit` | number | `20` | Items per page (max 100) |

**Example Request:**

```bash
curl "http://localhost:3001/api/tasks?status=in_progress&priority=urgent&page=1&limit=10"
```

**Success Response (200):**

```json
{
  "success": true,
  "message": "Tasks retrieved successfully",
  "data": [
    {
      "id": "task-abc123",
      "type": "medication",
      "status": "in_progress",
      "priority": "urgent",
      "pickupLocation": "Pharmacy",
      "deliveryLocation": "Room 105",
      "assignedRobot": "bot-01",
      "assignedRobotName": "Atlas",
      "progress": 65,
      "estimatedTime": 180,
      "actualTime": null,
      "deadline": "2026-02-12T15:00:00.000Z",
      "specialInstructions": "Handle with care - temperature sensitive",
      "failureReason": null,
      "createdAt": "2026-02-12T14:20:00.000Z",
      "assignedAt": "2026-02-12T14:20:05.000Z",
      "startedAt": "2026-02-12T14:21:00.000Z",
      "completedAt": null,
      "createdBy": "system"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 3,
    "totalPages": 1
  }
}
```

---

#### GET /api/tasks/:id

Retrieve a single task by ID.

**Authentication:** None

**Path Parameters:**

| Parameter | Type | Description |
|:----------|:-----|:------------|
| `id` | string | Task ID |

**Example Request:**

```bash
curl http://localhost:3001/api/tasks/task-abc123
```

**Success Response (200):**

```json
{
  "success": true,
  "message": "Task retrieved successfully",
  "data": {
    "id": "task-abc123",
    "type": "medication",
    "status": "in_progress",
    "priority": "urgent",
    "pickupLocation": "Pharmacy",
    "deliveryLocation": "Room 105",
    "assignedRobot": "bot-01",
    "assignedRobotName": "Atlas",
    "progress": 65,
    "estimatedTime": 180,
    "actualTime": null,
    "deadline": "2026-02-12T15:00:00.000Z",
    "specialInstructions": "Handle with care - temperature sensitive",
    "failureReason": null,
    "createdAt": "2026-02-12T14:20:00.000Z",
    "assignedAt": "2026-02-12T14:20:05.000Z",
    "startedAt": "2026-02-12T14:21:00.000Z",
    "completedAt": null,
    "createdBy": "system"
  }
}
```

**Error Responses:**

| Status | Message |
|:-------|:--------|
| 404 | `Task with id 'task-xyz' not found` |

---

#### POST /api/tasks

Create a new delivery task. If no robot is specified, the auto-assignment algorithm selects the best robot based on proximity (40%), battery level (30%), and historical performance (30%).

**Authentication:** None

**Request Body:**

| Field | Type | Required | Description |
|:------|:-----|:---------|:------------|
| `type` | string | Yes | `medication`, `lab_sample`, `supplies`, `equipment` |
| `priority` | string | Yes | `low`, `medium`, `high`, `urgent` |
| `pickupLocation` | string | Yes | Pickup location name (e.g., `Pharmacy`) |
| `deliveryLocation` | string | Yes | Delivery location name (e.g., `Room 105`) |
| `deadline` | string | No | ISO 8601 deadline timestamp |
| `specialInstructions` | string | No | Free-text instructions |
| `assignedRobot` | string | No | Robot ID for manual assignment |

**Example Request:**

```bash
curl -X POST http://localhost:3001/api/tasks \
  -H "Content-Type: application/json" \
  -d '{
    "type": "medication",
    "priority": "urgent",
    "pickupLocation": "Pharmacy",
    "deliveryLocation": "Room 105",
    "deadline": "2026-02-12T15:00:00.000Z",
    "specialInstructions": "Temperature-sensitive medication"
  }'
```

**Success Response (201):**

```json
{
  "success": true,
  "message": "Task created successfully",
  "data": {
    "id": "task-new-abc",
    "type": "medication",
    "status": "pending",
    "priority": "urgent",
    "pickupLocation": "Pharmacy",
    "deliveryLocation": "Room 105",
    "assignedRobot": null,
    "assignedRobotName": null,
    "progress": 0,
    "estimatedTime": null,
    "actualTime": null,
    "deadline": "2026-02-12T15:00:00.000Z",
    "specialInstructions": "Temperature-sensitive medication",
    "failureReason": null,
    "createdAt": "2026-02-12T14:45:00.000Z",
    "assignedAt": null,
    "startedAt": null,
    "completedAt": null,
    "createdBy": "user"
  }
}
```

**Error Responses:**

| Status | Message |
|:-------|:--------|
| 400 | `Missing required fields: type, pickupLocation` |
| 400 | `Invalid task type 'xyz'. Valid types: medication, lab_sample, supplies, equipment` |
| 400 | `Invalid priority 'xyz'. Valid priorities: low, medium, high, urgent` |
| 400 | `Pickup location and delivery location must be different` |
| 400 | `Assigned robot 'bot-99' not found` |

---

#### POST /api/tasks/:id/cancel

Cancel a pending or active task.

**Authentication:** None

**Path Parameters:**

| Parameter | Type | Description |
|:----------|:-----|:------------|
| `id` | string | Task ID |

**Example Request:**

```bash
curl -X POST http://localhost:3001/api/tasks/task-abc123/cancel
```

**Success Response (200):**

```json
{
  "success": true,
  "message": "Task cancelled successfully",
  "data": {
    "id": "task-abc123",
    "status": "cancelled",
    ...
  }
}
```

**Error Responses:**

| Status | Message |
|:-------|:--------|
| 400 | `Cannot cancel a completed task` |
| 400 | `Task is already cancelled` |
| 404 | `Task with id 'task-xyz' not found` |

---

#### GET /api/tasks/stats/summary

Retrieve task count statistics grouped by status.

**Authentication:** None

**Example Request:**

```bash
curl http://localhost:3001/api/tasks/stats/summary
```

**Success Response (200):**

```json
{
  "success": true,
  "message": "Task statistics retrieved successfully",
  "data": {
    "active": 2,
    "pending": 3,
    "completed": 41,
    "failed": 5,
    "cancelled": 3,
    "total": 54
  }
}
```

---

### Analytics

Endpoints for retrieving KPI dashboard data and chart data.

---

#### GET /api/analytics/dashboard

Retrieve key performance indicators (KPIs) for the fleet overview.

**Authentication:** None

**Example Request:**

```bash
curl http://localhost:3001/api/analytics/dashboard
```

**Success Response (200):**

```json
{
  "success": true,
  "message": "Dashboard data retrieved successfully",
  "data": {
    "deliveriesToday": 23,
    "deliveriesTodayChange": 15.0,
    "avgDeliveryTime": 4.2,
    "avgDeliveryTimeChange": -8.5,
    "successRate": 94.5,
    "successRateChange": 2.1,
    "costSavings": 1250.00,
    "costSavingsChange": 12.3,
    "fleetUtilization": 72.5,
    "fleetUtilizationChange": 5.8,
    "peakHour": "10:00 AM"
  }
}
```

**Data fields:**

| Field | Type | Description |
|:------|:-----|:------------|
| `deliveriesToday` | number | Total completed deliveries today |
| `deliveriesTodayChange` | number | Percentage change from yesterday |
| `avgDeliveryTime` | number | Average delivery time in minutes |
| `avgDeliveryTimeChange` | number | Percentage change (negative is improvement) |
| `successRate` | number | Delivery success rate percentage |
| `successRateChange` | number | Percentage change from yesterday |
| `costSavings` | number | Estimated cost savings in USD |
| `costSavingsChange` | number | Percentage change |
| `fleetUtilization` | number | Fleet utilization percentage |
| `fleetUtilizationChange` | number | Percentage change |
| `peakHour` | string | Hour with most deliveries |

---

#### GET /api/analytics/charts

Retrieve time-series chart data for analytics visualizations.

**Authentication:** None

**Query Parameters:**

| Parameter | Type | Default | Description |
|:----------|:-----|:--------|:------------|
| `timeRange` | string | `today` | Time range: `today`, `week`, `month` |

**Example Request:**

```bash
curl "http://localhost:3001/api/analytics/charts?timeRange=week"
```

**Success Response (200):**

```json
{
  "success": true,
  "message": "Chart data retrieved successfully",
  "data": {
    "timeRange": "week",
    "completionRate": [
      { "time": "08:00", "value": 85 },
      { "time": "09:00", "value": 92 },
      { "time": "10:00", "value": 95 }
    ],
    "avgDeliveryTime": [
      { "hour": "08:00", "value": 5.2 },
      { "hour": "09:00", "value": 4.8 },
      { "hour": "10:00", "value": 4.1 }
    ],
    "robotUtilization": [
      { "time": "08:00", "active": 2, "idle": 1, "charging": 0, "offline": 0 },
      { "time": "09:00", "active": 3, "idle": 0, "charging": 0, "offline": 0 }
    ],
    "taskDistribution": [
      { "name": "Medication", "value": 35, "color": "#3b82f6" },
      { "name": "Lab Samples", "value": 25, "color": "#10b981" },
      { "name": "Supplies", "value": 28, "color": "#f59e0b" },
      { "name": "Equipment", "value": 12, "color": "#8b5cf6" }
    ]
  }
}
```

**Error Responses:**

| Status | Message |
|:-------|:--------|
| 400 | `Invalid timeRange. Must be one of: today, week, month` |

---

### AI Copilot

Endpoints for the conversational AI assistant powered by Google Gemini 2.0 Flash with intelligent mock fallback.

---

#### POST /api/ai/chat

Send a message to the AI Copilot and receive a context-aware response. The AI has access to live fleet state including robot positions, battery levels, active tasks, recent alerts, and performance metrics.

**Authentication:** None

**Request Body:**

| Field | Type | Required | Description |
|:------|:-----|:---------|:------------|
| `message` | string | Yes | User message / question |
| `history` | array | No | Previous conversation messages for context |

**History entry format:**

```json
{ "role": "user" | "assistant", "content": "message text" }
```

**Example Request:**

```bash
curl -X POST http://localhost:3001/api/ai/chat \
  -H "Content-Type: application/json" \
  -d '{
    "message": "Why did Atlas fail its last task?",
    "history": [
      { "role": "user", "content": "How is the fleet doing?" },
      { "role": "assistant", "content": "The fleet is performing well with 2 out of 3 robots active..." }
    ]
  }'
```

**Success Response (200):**

```json
{
  "success": true,
  "message": "AI response generated",
  "data": {
    "message": "Atlas (bot-01) experienced a motor controller fault during its last delivery task from Pharmacy to Room 105. The failure occurred at approximately 14:22 UTC when the robot was near Corridor A. Root cause analysis suggests a momentary power surge affected the motor driver board. Recommendation: Schedule a diagnostic check on Atlas's motor controller and clear the error state before reassigning tasks.",
    "suggestions": [
      "Schedule maintenance for Atlas",
      "Reassign pending tasks to Nova",
      "View Atlas sensor logs"
    ],
    "model": "gemini"
  }
}
```

**Response fields:**

| Field | Type | Description |
|:------|:-----|:------------|
| `message` | string | AI-generated response text |
| `suggestions` | string[] | Follow-up question suggestions (optional) |
| `analysis` | object | Structured analysis data (optional) |
| `model` | string | `gemini` (real API) or `mock` (fallback) |

**Error Responses:**

| Status | Message |
|:-------|:--------|
| 400 | `Message is required and must be a non-empty string` |

---

#### POST /api/ai/analyze

Request a deep analysis of a specific task (root cause analysis, failure diagnostics, optimization).

**Authentication:** None

**Request Body:**

| Field | Type | Required | Description |
|:------|:-----|:---------|:------------|
| `taskId` | string | Yes | Task ID to analyze |

**Example Request:**

```bash
curl -X POST http://localhost:3001/api/ai/analyze \
  -H "Content-Type: application/json" \
  -d '{ "taskId": "task-abc123" }'
```

**Success Response (200):**

```json
{
  "success": true,
  "message": "Task analysis generated",
  "data": {
    "message": "## Task Analysis: task-abc123\n\n**Status:** Failed\n**Root Cause:** Motor controller fault detected at 14:22 UTC...\n\n**Recommendations:**\n1. Run diagnostic on Atlas motor controller\n2. Check power supply voltage stability...",
    "suggestions": [
      "Show related alerts",
      "Compare with similar failures"
    ],
    "model": "mock"
  }
}
```

**Error Responses:**

| Status | Message |
|:-------|:--------|
| 400 | `taskId is required and must be a non-empty string` |

---

#### GET /api/ai/suggestions

Retrieve proactive AI-generated suggestions based on the current fleet state.

**Authentication:** None

**Example Request:**

```bash
curl http://localhost:3001/api/ai/suggestions
```

**Success Response (200):**

```json
{
  "success": true,
  "message": "Proactive suggestions generated",
  "data": [
    {
      "id": "sug-001",
      "type": "warning",
      "title": "Low Battery Alert",
      "message": "Nova (bot-02) battery at 18%. Recommend sending to charging station before next task assignment.",
      "robotId": "bot-02",
      "action": "Send to charge",
      "timestamp": "2026-02-12T14:30:00.000Z"
    },
    {
      "id": "sug-002",
      "type": "optimization",
      "title": "Route Optimization Available",
      "message": "Reordering the task queue could reduce average delivery time by 12%.",
      "action": "Optimize routes",
      "timestamp": "2026-02-12T14:30:00.000Z"
    }
  ]
}
```

**Suggestion types:**

| Type | Description |
|:-----|:------------|
| `warning` | Fleet health or safety concerns |
| `optimization` | Performance improvement opportunities |
| `maintenance` | Scheduled or preventive maintenance recommendations |
| `info` | General informational suggestions |

---

### Alerts

Endpoints for querying and managing fleet alerts.

---

#### GET /api/alerts

Retrieve all alerts with optional filtering and pagination.

**Authentication:** None

**Query Parameters:**

| Parameter | Type | Default | Description |
|:----------|:-----|:--------|:------------|
| `severity` | string | -- | Filter: `critical`, `warning`, `info` |
| `acknowledged` | string | -- | Filter: `true` or `false` |
| `search` | string | -- | Keyword search in alert message |
| `page` | number | `1` | Page number |
| `limit` | number | `20` | Items per page (max 100) |

**Example Request:**

```bash
curl "http://localhost:3001/api/alerts?severity=critical&acknowledged=false&page=1&limit=10"
```

**Success Response (200):**

```json
{
  "success": true,
  "message": "Alerts retrieved successfully",
  "data": [
    {
      "id": "alert-abc123",
      "severity": "critical",
      "message": "Motor controller fault - robot immobilized",
      "robotId": "bot-01",
      "robotName": "Atlas",
      "taskId": "task-xyz789",
      "source": "simulation",
      "acknowledged": false,
      "timestamp": "2026-02-12T14:22:00.000Z",
      "details": "Motor driver board experienced power surge"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 10,
    "total": 2,
    "totalPages": 1
  }
}
```

---

#### GET /api/alerts/stats

Retrieve alert statistics grouped by severity.

**Authentication:** None

**Example Request:**

```bash
curl http://localhost:3001/api/alerts/stats
```

**Success Response (200):**

```json
{
  "success": true,
  "message": "Alert statistics retrieved successfully",
  "data": {
    "total": 42,
    "critical": 3,
    "warning": 15,
    "info": 24,
    "unacknowledged": 8
  }
}
```

---

#### POST /api/alerts/:id/acknowledge

Acknowledge a single alert.

**Authentication:** None

**Path Parameters:**

| Parameter | Type | Description |
|:----------|:-----|:------------|
| `id` | string | Alert ID |

**Example Request:**

```bash
curl -X POST http://localhost:3001/api/alerts/alert-abc123/acknowledge
```

**Success Response (200):**

```json
{
  "success": true,
  "message": "Alert acknowledged successfully",
  "data": {
    "id": "alert-abc123",
    "severity": "critical",
    "message": "Motor controller fault - robot immobilized",
    "acknowledged": true,
    ...
  }
}
```

**Error Responses:**

| Status | Message |
|:-------|:--------|
| 404 | `Alert not found` |

---

#### POST /api/alerts/acknowledge-all

Acknowledge all unacknowledged alerts at once.

**Authentication:** None

**Example Request:**

```bash
curl -X POST http://localhost:3001/api/alerts/acknowledge-all
```

**Success Response (200):**

```json
{
  "success": true,
  "message": "8 alerts acknowledged successfully",
  "data": {
    "acknowledgedCount": 8
  }
}
```

---

### Logs

Endpoints for querying system activity logs.

---

#### GET /api/logs

Retrieve activity logs with optional filtering. Uses offset-based pagination.

**Authentication:** None

**Query Parameters:**

| Parameter | Type | Default | Description |
|:----------|:-----|:--------|:------------|
| `level` | string | -- | Filter: `ERROR`, `WARN`, `INFO`, `DEBUG` |
| `robotId` | string | -- | Filter by robot ID |
| `taskId` | string | -- | Filter by task ID |
| `search` | string | -- | Keyword search in log message |
| `dateFrom` | string | -- | Filter logs after this date (ISO 8601) |
| `dateTo` | string | -- | Filter logs before this date (ISO 8601) |
| `limit` | number | `100` | Max items to return (max 500) |
| `offset` | number | `0` | Number of items to skip |

**Example Request:**

```bash
curl "http://localhost:3001/api/logs?level=ERROR&robotId=bot-01&limit=50&offset=0"
```

**Success Response (200):**

```json
{
  "success": true,
  "message": "Logs retrieved successfully",
  "data": [
    {
      "id": "log-abc123",
      "timestamp": "2026-02-12T14:22:00.000Z",
      "level": "ERROR",
      "source": "simulation",
      "robotId": "bot-01",
      "taskId": "task-xyz789",
      "message": "Motor controller fault - robot immobilized",
      "metadata": {
        "robotName": "Atlas",
        "location": "Corridor A"
      }
    }
  ],
  "pagination": {
    "offset": 0,
    "limit": 50,
    "total": 12,
    "hasMore": false
  }
}
```

---

#### GET /api/logs/stats

Retrieve log count statistics grouped by level.

**Authentication:** None

**Example Request:**

```bash
curl http://localhost:3001/api/logs/stats
```

**Success Response (200):**

```json
{
  "success": true,
  "message": "Log statistics retrieved successfully",
  "data": {
    "error": 8,
    "warn": 34,
    "info": 312,
    "debug": 58,
    "total": 412
  }
}
```

---

### Health

System health check endpoint.

---

#### GET /api/health

Returns server status, current timestamp, and uptime.

**Authentication:** None

**Example Request:**

```bash
curl http://localhost:3001/api/health
```

**Success Response (200):**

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

---

## WebSocket Events

The backend uses **Socket.io** for real-time bidirectional communication. Events are broadcast to clients in the `fleet` room.

### Connection

| Property | Value |
|:---------|:------|
| URL (dev) | `http://localhost:3001` |
| URL (prod) | `https://your-domain.com` |
| Path | `/socket.io/` |
| Transports | `websocket`, `polling` |
| Ping interval | 25,000 ms |
| Ping timeout | 20,000 ms |

**Connecting from the frontend:**

```typescript
import { io } from 'socket.io-client'

const socket = io('http://localhost:3001', {
  transports: ['websocket', 'polling'],
})

socket.on('connect', () => {
  console.log('Connected:', socket.id)
})
```

### Client-to-Server Events

| Event | Payload | Description |
|:------|:--------|:------------|
| `join:fleet` | -- | Join the fleet room for broadcasts (auto-joined on connect) |
| `join:robot` | `robotId: string` | Subscribe to updates for a specific robot |
| `leave:robot` | `robotId: string` | Unsubscribe from a specific robot's updates |

### Server-to-Client Events

#### `robot:update`

Emitted when a robot's status changes (idle, active, charging, error).

**Frequency:** On status change

```json
{
  "id": "bot-01",
  "name": "Atlas",
  "status": "active",
  "battery": 78.5,
  "position": { "x": 12.4, "y": 8.2, "z": 0 },
  "currentTask": "task-abc123",
  "currentTaskName": "Medication Delivery",
  "speed": 0.35,
  "location": "Corridor A",
  "lastSeen": "2026-02-12T14:30:00.000Z",
  "sensorData": { ... },
  "successRate": 94.2,
  "totalTasksCompleted": 47,
  "maintenanceRequired": false,
  "chargeCycles": 12
}
```

#### `robot:position`

Emitted every simulation tick with updated robot coordinates.

**Frequency:** Every 2 seconds

```json
{
  "robotId": "bot-01",
  "position": {
    "x": 12.4,
    "y": 8.2,
    "z": 0
  }
}
```

#### `task:update`

Emitted when a task's status or progress changes.

**Frequency:** On task state change

```json
{
  "id": "task-abc123",
  "type": "medication",
  "status": "in_progress",
  "priority": "urgent",
  "pickupLocation": "Pharmacy",
  "deliveryLocation": "Room 105",
  "assignedRobot": "bot-01",
  "assignedRobotName": "Atlas",
  "progress": 72,
  ...
}
```

#### `task:created`

Emitted when a new task is created (by user or auto-generated by simulation).

**Frequency:** On task creation

```json
{
  "id": "task-new-abc",
  "type": "supplies",
  "status": "pending",
  "priority": "medium",
  "pickupLocation": "Supply Room",
  "deliveryLocation": "Room 108",
  ...
}
```

#### `alert:new`

Emitted when a new alert is generated by the simulation engine.

**Frequency:** On alert generation

```json
{
  "id": "alert-abc123",
  "severity": "warning",
  "message": "Obstacle detected on path - rerouting",
  "robotId": "bot-02",
  "robotName": "Nova",
  "taskId": "task-xyz789",
  "source": "simulation",
  "acknowledged": false,
  "timestamp": "2026-02-12T14:30:00.000Z",
  "details": null
}
```

#### `fleet:status`

Full fleet state snapshot broadcast periodically.

**Frequency:** Every 2 seconds

```json
{
  "robots": [ ... ],
  "activeTasks": 2,
  "pendingTasks": 3,
  "onlineCount": 3,
  "healthScore": 92.5
}
```

#### `metrics:update`

Updated KPI and chart data.

**Frequency:** Every 10 seconds

```json
{
  "deliveriesToday": 23,
  "successRate": 94.5,
  "avgDeliveryTime": 4.2,
  "fleetUtilization": 72.5
}
```

---

## Rate Limiting

The API includes rate limiting middleware to prevent abuse.

| Property | Value |
|:---------|:------|
| Window | 1 minute |
| Max requests | 100 per IP per window |
| Response on limit | `429 Too Many Requests` |

Rate limit headers are included in responses:

```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1707753600
```
