# RoboOps AI -- User Guide

A complete guide for operators, administrators, and viewers using the RoboOps AI platform.

---

## Table of Contents

- [Getting Started](#getting-started)
  - [Logging In](#logging-in)
  - [First-Time Setup](#first-time-setup)
  - [Navigation](#navigation)
- [Dashboard](#dashboard)
  - [Fleet Overview](#fleet-overview)
  - [3D Hospital Map](#3d-hospital-map)
  - [Robot Status Cards](#robot-status-cards)
  - [Metrics Panel](#metrics-panel)
  - [Task Queue](#task-queue)
  - [Quick Actions](#quick-actions)
- [Task Management](#task-management)
  - [Creating a Task](#creating-a-task)
  - [Monitoring Tasks](#monitoring-tasks)
  - [Filtering and Searching](#filtering-and-searching)
  - [Task Details](#task-details)
  - [Cancelling a Task](#cancelling-a-task)
- [AI Copilot](#ai-copilot)
  - [Overview](#ai-copilot-overview)
  - [Asking Questions](#asking-questions)
  - [Example Questions](#example-questions)
  - [Quick Questions](#quick-questions)
  - [Proactive Suggestions](#proactive-suggestions)
- [Analytics](#analytics)
  - [KPI Cards](#kpi-cards)
  - [Performance Charts](#performance-charts)
  - [Exporting Data](#exporting-data)
- [Alerts](#alerts)
  - [Severity Levels](#severity-levels)
  - [Viewing Alerts](#viewing-alerts)
  - [Acknowledging Alerts](#acknowledging-alerts)
  - [Filtering Alerts](#filtering-alerts)
- [Activity Logs](#activity-logs)
  - [Log Viewer](#log-viewer)
  - [Filtering Logs](#filtering-logs)
  - [Log Levels](#log-levels)
- [Settings](#settings)
  - [Notification Preferences](#notification-preferences)
  - [Display Options](#display-options)
  - [Account Management](#account-management)
- [FAQ](#faq)

---

## Getting Started

### Logging In

1. Open the RoboOps AI platform in your browser (typically `http://localhost:5173` for development or your production URL)
2. You will see the login page
3. Enter your credentials:

| Role | Email | Password |
|:-----|:------|:---------|
| Admin | `admin@roboops.ai` | `admin123` |
| Operator | `operator@roboops.ai` | `operator123` |
| Viewer | `viewer@roboops.ai` | `viewer123` |

4. Click **Sign In**
5. You will be redirected to the Dashboard

**Registering a new account:**
- Click the **Register** link on the login page
- Enter your name, email, and password
- New accounts are created with the **Viewer** role (read-only access)
- An administrator can upgrade your role as needed

### First-Time Setup

After your first login, the platform is immediately functional:

- The **simulation engine** is already running on the backend, generating live data for three hospital delivery robots
- The **Dashboard** will show real-time robot positions, battery levels, and active tasks
- **No additional configuration is required** for the demo -- everything works out of the box

### Navigation

The left sidebar provides access to all sections of the platform:

| Icon | Section | Description |
|:-----|:--------|:------------|
| Grid | **Dashboard** | Real-time fleet overview with 3D map |
| Clipboard | **Tasks** | Create and manage delivery tasks |
| Bar Chart | **Analytics** | Performance metrics and charts |
| Brain | **AI Copilot** | Conversational AI assistant |
| Bell | **Alerts** | Real-time alert feed |
| Terminal | **Logs** | System activity logs |
| Gear | **Settings** | Preferences and account settings |

The sidebar can be collapsed by clicking the toggle button to maximize workspace.

The **Header** displays:
- Platform logo and name
- Notification bell (shows unread alert count)
- User avatar with dropdown menu (profile, settings, logout)

---

## Dashboard

The Dashboard is your primary operational view. It provides a real-time snapshot of the entire fleet in one screen.

### Fleet Overview

The Fleet Overview bar at the top displays aggregate fleet statistics:

| Metric | Description |
|:-------|:------------|
| **Robots Online** | Number of robots currently connected (active, idle, or charging) |
| **Active Tasks** | Number of tasks currently being executed by robots |
| **Health Score** | Overall fleet health percentage based on robot status and success rates |
| **Today's Deliveries** | Total number of completed deliveries today |

These values update every 2 seconds via WebSocket.

### 3D Hospital Map

The centerpiece of the Dashboard is an interactive 3D map of the hospital floor plan built with Three.js.

**What it shows:**
- Hospital layout (rooms, corridors, pharmacy, lab, nurse station, charging stations)
- Robot positions with color-coded indicators
- Robot movement paths (updated in real-time)

**Robot color coding:**

| Color | Status |
|:------|:-------|
| Green | Active (executing a task) |
| Yellow | Idle (available for assignment) |
| Blue | Charging (at charging station) |
| Red | Error (fault detected) |

**Interacting with the map:**
- **Rotate:** Click and drag to rotate the view
- **Zoom:** Scroll wheel to zoom in/out
- **Pan:** Right-click and drag to pan
- **Click a robot:** Shows a detail popup with the robot's current task, battery level, and location

### Robot Status Cards

Below the map, three robot cards display detailed information for each robot:

| Field | Description |
|:------|:------------|
| **Name** | Robot name (Atlas, Nova, or Titan) |
| **Status** | Current state with color indicator |
| **Battery** | Battery percentage with visual bar (red below 20%, yellow 20-50%, green above 50%) |
| **Current Task** | Name of the active task, or "Idle" if none |
| **Location** | Current named location in the hospital |
| **Speed** | Current speed in m/s |

**Quick actions on robot cards:**
- **Stop** -- Emergency stop the robot (cancels current task)
- **Charge** -- Send the robot to the nearest charging station
- **Resume** -- Resume normal operation

### Metrics Panel

A row of KPI cards showing today's performance at a glance:

| KPI | Description |
|:----|:------------|
| Deliveries Today | Count of completed deliveries with trend arrow |
| Avg Delivery Time | Average time per delivery in minutes |
| Success Rate | Percentage of tasks completed successfully |
| Fleet Utilization | Percentage of time robots are actively working |

Each KPI card shows a percentage change compared to the previous period (positive in green, negative in red).

### Task Queue

A mini list of the top active and pending tasks with:
- Task type icon
- Pickup and delivery locations
- Assigned robot name
- Progress bar with percentage

Click any task to open its detail view.

### Quick Actions

Action buttons for common operations:
- **Create Task** -- Opens the task creation form
- **Emergency Stop All** -- Stops all robots immediately
- **Pause Fleet** -- Pauses all robot operations

---

## Task Management

### Creating a Task

1. Navigate to the **Tasks** page from the sidebar
2. Click the **Create Task** button
3. Fill in the task form:

| Field | Description | Required |
|:------|:------------|:---------|
| **Task Type** | Type of delivery: Medication, Lab Sample, Supplies, or Equipment | Yes |
| **Priority** | Urgency level: Low, Medium, High, or Urgent | Yes |
| **Pickup Location** | Where the robot picks up the payload (e.g., Pharmacy, Laboratory) | Yes |
| **Delivery Location** | Where the payload is delivered (e.g., Room 105, Nurse Station) | Yes |
| **Deadline** | Optional deadline for task completion | No |
| **Special Instructions** | Free-text notes for the delivery (e.g., "Temperature-sensitive") | No |
| **Assign Robot** | Manually select a robot, or leave empty for auto-assignment | No |

4. Click **Create Task**
5. The task appears in the task list and is broadcast to all connected users

**Auto-Assignment:**
When no robot is specified, the system automatically selects the best robot based on:
- **Proximity (40%)** -- How close the robot is to the pickup location
- **Battery Level (30%)** -- Robots with more battery are preferred
- **Performance History (30%)** -- Robots with higher success rates are preferred

### Monitoring Tasks

The task list shows all tasks organized by status tabs:

| Tab | Description |
|:----|:------------|
| **Active** | Tasks currently being executed (status: `in_progress`) |
| **Pending** | Tasks waiting for robot assignment (status: `pending`, `assigned`) |
| **Completed** | Successfully delivered tasks |
| **Failed** | Tasks that failed during execution |
| **All** | All tasks regardless of status |

Each task row displays:
- Task ID and type icon
- Pickup to Delivery route
- Assigned robot name
- Priority badge (color-coded)
- Progress bar with percentage
- Estimated time of arrival (ETA)
- Action buttons

### Filtering and Searching

Use the filter controls above the task list:

| Filter | Options |
|:-------|:--------|
| **Search** | Free-text search across task fields |
| **Priority** | Low, Medium, High, Urgent, or All |
| **Status** | Pending, Assigned, In Progress, Completed, Failed, Cancelled, or All |
| **Robot** | Filter by assigned robot (Atlas, Nova, Titan, or All) |
| **Date Range** | Filter by creation date |

### Task Details

Click any task to open the detail view, which shows:

- **Timeline:** Visual timeline of task events (created, assigned, started, completed/failed)
- **Route:** Pickup and delivery locations
- **Robot Info:** Assigned robot details
- **Progress:** Current completion percentage
- **Failure Reason:** If the task failed, the diagnostic reason is displayed
- **Special Instructions:** Any notes attached to the task

### Cancelling a Task

1. Find the task in the task list
2. Click the task to open its detail view (or click the cancel action icon)
3. Click **Cancel Task**
4. The task status changes to `cancelled` and the robot is freed for other assignments

> **Note:** Completed tasks cannot be cancelled. Already-cancelled tasks show a notification.

---

## AI Copilot

### AI Copilot Overview

The AI Copilot is a conversational assistant that understands your fleet in real-time. It is powered by Google Gemini 2.0 Flash and has full context of:

- Current robot positions, battery levels, and statuses
- Active, pending, and recently completed tasks
- Recent alerts and failure events
- Fleet performance metrics

When no Gemini API key is configured, the AI Copilot uses an intelligent mock engine that still generates context-aware responses using real fleet data.

### Asking Questions

1. Navigate to **AI Copilot** from the sidebar
2. Type your question in the chat input at the bottom
3. Press **Enter** or click the send button
4. The AI responds with a context-aware answer

The AI can:
- **Diagnose failures:** "Why did Atlas fail its last task?"
- **Recommend actions:** "Which robot should handle an urgent medication delivery?"
- **Summarize performance:** "Give me today's performance summary"
- **Predict issues:** "Which robot needs maintenance soon?"
- **Optimize operations:** "How can we improve delivery efficiency?"

### Example Questions

Here are effective questions to ask the AI Copilot:

**Fleet Status:**
- "What is the current status of all robots?"
- "Which robots are currently idle?"
- "Is any robot running low on battery?"

**Task Management:**
- "What tasks are currently in progress?"
- "How many deliveries have we completed today?"
- "Which robot is best suited for an urgent lab sample delivery from the Laboratory to Room 108?"

**Failure Analysis:**
- "Why did the last task fail?"
- "What caused the error on Nova?"
- "Analyze the failure pattern for this week"

**Optimization:**
- "How can we reduce average delivery time?"
- "What is our peak delivery hour and why?"
- "Suggest improvements for fleet utilization"

**Predictive:**
- "Which robot is most likely to need charging soon?"
- "Predict tomorrow's busiest hours"
- "Are there any maintenance issues I should be aware of?"

### Quick Questions

The AI Copilot page includes preset quick question buttons for common queries:

- "Why did Robot #X fail its last task?"
- "Which robot is best for urgent deliveries right now?"
- "What's causing delays today?"
- "How can we improve delivery efficiency?"
- "Show me today's performance summary"
- "Predict tomorrow's peak hours"
- "Which robot needs maintenance soon?"
- "Analyze last week's failed tasks"

Click any button to instantly send that question to the AI.

### Proactive Suggestions

The AI Copilot also generates proactive suggestions based on the current fleet state. These appear in a panel next to the chat and may include:

- **Battery warnings:** "Nova battery at 18% -- recommend charging before next assignment"
- **Optimization tips:** "Reordering the task queue could save 12% delivery time"
- **Maintenance alerts:** "Atlas has completed 50 tasks since last maintenance check"
- **Workload balancing:** "Titan is underutilized -- consider assigning more equipment deliveries"

---

## Analytics

The Analytics page provides data-driven insights into fleet performance through interactive charts and KPI cards.

### KPI Cards

Six key performance indicators with trend indicators:

| KPI | Description | Trend |
|:----|:------------|:------|
| **Deliveries Today** | Total completed deliveries | Up/down vs. yesterday |
| **Avg Delivery Time** | Mean delivery duration in minutes | Down is better |
| **Success Rate** | Percentage of tasks completed without failure | Higher is better |
| **Cost Savings** | Estimated operational savings in USD | Up is better |
| **Fleet Utilization** | Percentage of robot working time vs. idle time | Higher is better |
| **Peak Hour** | The hour with the most deliveries | Informational |

### Performance Charts

Four interactive charts powered by Recharts:

**1. Delivery Completion Rate (Line Chart)**
- X-axis: Time of day (hours)
- Y-axis: Completion rate percentage
- Shows how delivery success varies throughout the day

**2. Average Delivery Time by Hour (Bar Chart)**
- X-axis: Hour of day
- Y-axis: Average time in minutes
- Helps identify peak congestion periods

**3. Robot Utilization Over Time (Stacked Area Chart)**
- X-axis: Time
- Y-axis: Number of robots
- Stacked areas: Active, Idle, Charging, Offline
- Visualizes fleet activity distribution

**4. Task Type Distribution (Donut Chart)**
- Segments: Medication, Lab Samples, Supplies, Equipment
- Shows the breakdown of delivery types

**Time Range Selector:**
Switch between `Today`, `This Week`, and `This Month` to adjust the chart data range.

### Exporting Data

Click the **Export CSV** button to download the current analytics data as a CSV file for external analysis in Excel or other tools.

---

## Alerts

The Alerts page displays a real-time feed of system events that require attention.

### Severity Levels

| Severity | Color | Examples |
|:---------|:------|:---------|
| **Critical** | Red | Robot offline, motor controller fault, task failure, emergency stop, communication loss |
| **Warning** | Orange/Yellow | Obstacle detected, low battery, path rerouting, pedestrian detected, narrow passage |
| **Info** | Blue | Task completed, charging started, sensor calibration done, route optimized |

### Viewing Alerts

The alert feed shows the most recent alerts in reverse chronological order (newest first). Each alert card displays:

- **Severity badge** (color-coded)
- **Message** describing the event
- **Robot name** (if applicable)
- **Task ID** (if applicable)
- **Timestamp** (relative and absolute)
- **Acknowledged status** (checkmark if acknowledged)

New alerts appear at the top with a brief highlight animation. A toast notification also appears briefly in the corner of the screen.

### Acknowledging Alerts

Acknowledging an alert indicates that an operator has seen and handled the event.

**Acknowledge a single alert:**
1. Find the alert in the feed
2. Click the **Acknowledge** button on the alert card

**Acknowledge all alerts:**
1. Click the **Acknowledge All** button at the top of the alerts page
2. All unacknowledged alerts will be marked as acknowledged

### Filtering Alerts

Use the filter controls to narrow the alert feed:

| Filter | Options |
|:-------|:--------|
| **Severity** | Critical, Warning, Info, or All |
| **Status** | Acknowledged, Unacknowledged, or All |
| **Search** | Free-text search in alert messages |

---

## Activity Logs

The Logs page provides a terminal-style view of all system activity -- robot movements, task events, errors, and diagnostics.

### Log Viewer

The log viewer presents entries in a terminal-inspired format:
- Each line shows: `[TIMESTAMP] [LEVEL] [SOURCE] message`
- Log entries are color-coded by level for quick scanning
- New logs stream in at the top as they are generated

### Filtering Logs

| Filter | Options | Description |
|:-------|:--------|:------------|
| **Level** | ERROR, WARN, INFO, DEBUG, or All | Filter by log severity |
| **Robot** | Atlas, Nova, Titan, or All | Filter by robot source |
| **Task** | Task ID | Filter logs related to a specific task |
| **Search** | Free text | Search within log messages |
| **Date Range** | From / To date pickers | Filter by timestamp |

### Log Levels

| Level | Color | Description |
|:------|:------|:------------|
| **ERROR** | Red | Critical failures: motor faults, navigation errors, sensor malfunctions |
| **WARN** | Yellow | Warnings: obstacles detected, low battery, path recalculations |
| **INFO** | Blue/White | Normal operations: task checkpoints, route optimizations, completions |
| **DEBUG** | Gray | Detailed diagnostic information: speed adjustments, sensor readings |

---

## Settings

The Settings page allows customization of your experience and account.

### Notification Preferences

Configure how you receive alerts:

| Setting | Description |
|:--------|:------------|
| **Desktop Notifications** | Enable/disable browser push notifications for alerts |
| **Sound Alerts** | Enable/disable audio notifications for critical alerts |
| **Critical Only** | Only receive notifications for critical-severity alerts |
| **Email Notifications** | Configure email alerts (requires email setup) |

### Display Options

| Setting | Description |
|:--------|:------------|
| **Theme** | Light or Dark mode |
| **Sidebar** | Expanded or collapsed by default |
| **Map View** | 3D or 2D default view |
| **Auto-Refresh** | Enable/disable automatic data refresh |
| **Refresh Interval** | Set the data refresh frequency |

### Account Management

| Action | Description |
|:-------|:------------|
| **View Profile** | See your name, email, and role |
| **Change Password** | Update your account password |
| **Logout** | End your session and return to the login page |

---

## FAQ

### General

**Q: Do I need to install anything to use RoboOps AI?**
A: No. RoboOps AI is a web application -- you just need a modern web browser (Chrome, Firefox, Safari, or Edge).

**Q: Are the robots real?**
A: The demo uses an in-memory simulation engine that models three autonomous delivery robots in a hospital environment. No real hardware is required. The simulation generates realistic telemetry, task execution, and failure scenarios.

**Q: Does the AI Copilot require an API key?**
A: No. When no Gemini API key is configured, the AI Copilot uses an intelligent mock engine that generates context-aware responses using real fleet data. For enhanced AI capabilities, a Google Gemini API key can be configured in the backend.

### Dashboard

**Q: Why does the dashboard data update every 2 seconds?**
A: The simulation engine runs on a 2-second tick cycle. Each tick updates robot positions, battery levels, task progress, and generates new events. These updates are pushed to your browser via WebSocket.

**Q: What does the health score represent?**
A: The fleet health score is a composite metric based on robot statuses (online vs. offline), battery levels, task success rates, and the absence of critical alerts. A score above 90% indicates a healthy fleet.

### Tasks

**Q: How does auto-assignment work?**
A: When you create a task without specifying a robot, the system scores all available robots using a weighted formula: proximity to the pickup location (40%), battery level (30%), and historical success rate (30%). The highest-scoring robot is assigned the task.

**Q: What happens when a task fails?**
A: When a task fails, the robot's status returns to idle, an alert is generated with the failure reason, and the task status changes to `failed`. You can view the failure reason in the task detail view. The AI Copilot can provide root cause analysis for failed tasks.

**Q: Can I retry a failed task?**
A: Create a new task with the same parameters. The auto-assignment algorithm will select the best available robot for the retry.

### AI Copilot

**Q: How does the AI know about my fleet?**
A: Every AI request is enriched with the current fleet state -- robot positions, battery levels, active tasks, recent alerts, and performance metrics. This context is injected into the AI system prompt so it can provide informed, specific answers.

**Q: What is the difference between "gemini" and "mock" responses?**
A: The response includes a `model` field. `gemini` means the response was generated by Google Gemini AI. `mock` means the response was generated by the built-in mock engine (used when no API key is configured). Both provide context-aware responses.

### Alerts

**Q: What should I do when I see a critical alert?**
A: Critical alerts require immediate attention. Typical responses include:
1. Check the affected robot's status on the Dashboard
2. If the robot is in error state, consider sending it to charge or issuing a stop command
3. Review any affected tasks and reassign if needed
4. Use the AI Copilot to diagnose the root cause
5. Acknowledge the alert once addressed

**Q: Do acknowledged alerts disappear?**
A: No. Acknowledged alerts remain in the feed but are visually dimmed. You can filter to show only unacknowledged alerts using the status filter.

### Troubleshooting

**Q: The dashboard is not updating. What should I do?**
A: The dashboard relies on a WebSocket connection. Try these steps:
1. Check your browser's developer console (F12) for connection errors
2. Refresh the page (F5)
3. Verify the backend is running (check the health endpoint)
4. Ensure no firewall or proxy is blocking WebSocket connections

**Q: I cannot create tasks. The button does nothing.**
A: Check your user role. Viewers have read-only access and cannot create tasks. Contact an administrator to upgrade your role to Operator or Admin.

**Q: The 3D map is slow or not rendering.**
A: The 3D map requires WebGL support and reasonable GPU capabilities. Try:
1. Update your graphics drivers
2. Close other GPU-intensive applications
3. Use Chrome or Firefox for best WebGL performance
4. If the issue persists, the platform may offer a 2D fallback mode
