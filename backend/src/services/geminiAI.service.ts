import { GoogleGenerativeAI, GenerativeModel } from '@google/generative-ai'
import { v4 as uuidv4 } from 'uuid'
import { environment } from '../config/environment'
import { logger } from '../config/logger'
import { simulation } from './simulation.service'
import type { AIChatResponse, ChatMessage, ProactiveSuggestion } from '../types/ai.types'
import type { Robot } from '../types/robot.types'
import type { Task } from '../types/task.types'
import type { KPIData } from '../types/simulation.types'

// ---------------------------------------------------------------------------
// Coordination decision types
// ---------------------------------------------------------------------------

export interface CoordinationCandidate {
  id: string
  name: string
  status: string
  battery: number
  location: string
  currentTask: string | null
}

export interface CoordinationDecision {
  id: string
  timestamp: string
  taskType: string
  taskId: string
  selectedRobot: { id: string; name: string }
  reason: string
  alternativesConsidered: Array<{
    id: string
    name: string
    reason: string
  }>
  confidence: number
}

const MAX_COORDINATION_LOG_SIZE = 20

// ---------------------------------------------------------------------------
// Helper: derive fleet context from simulation state
// ---------------------------------------------------------------------------

interface FleetContext {
  robots: Robot[]
  tasks: Task[]
  activeRobots: Robot[]
  idleRobots: Robot[]
  chargingRobots: Robot[]
  errorRobots: Robot[]
  offlineRobots: Robot[]
  pendingTasks: Task[]
  inProgressTasks: Task[]
  completedTasks: Task[]
  failedTasks: Task[]
  lowBatteryRobots: Robot[]
  maintenanceDueRobots: Robot[]
  avgBattery: number
  avgSuccessRate: number
  totalCompleted: number
}

function getFleetContext(): FleetContext {
  const robots = simulation.getRobots()
  const tasks = simulation.getTasks()

  const activeRobots = robots.filter(r => r.status === 'active')
  const idleRobots = robots.filter(r => r.status === 'idle')
  const chargingRobots = robots.filter(r => r.status === 'charging')
  const errorRobots = robots.filter(r => r.status === 'error')
  const offlineRobots = robots.filter(r => r.status === 'offline')

  const pendingTasks = tasks.filter(t => t.status === 'pending')
  const inProgressTasks = tasks.filter(t => t.status === 'in_progress')
  const completedTasks = tasks.filter(t => t.status === 'completed')
  const failedTasks = tasks.filter(t => t.status === 'failed')

  const lowBatteryRobots = robots.filter(r => r.battery < 30)
  const maintenanceDueRobots = robots.filter(r => r.maintenanceRequired)

  const avgBattery = robots.length > 0
    ? Math.round(robots.reduce((sum, r) => sum + r.battery, 0) / robots.length)
    : 0

  const avgSuccessRate = robots.length > 0
    ? Math.round((robots.reduce((sum, r) => sum + r.successRate, 0) / robots.length) * 10) / 10
    : 0

  const totalCompleted = robots.reduce((sum, r) => sum + r.totalTasksCompleted, 0)

  return {
    robots,
    tasks,
    activeRobots,
    idleRobots,
    chargingRobots,
    errorRobots,
    offlineRobots,
    pendingTasks,
    inProgressTasks,
    completedTasks,
    failedTasks,
    lowBatteryRobots,
    maintenanceDueRobots,
    avgBattery,
    avgSuccessRate,
    totalCompleted,
  }
}

function buildFleetSummaryText(ctx: FleetContext): string {
  const robotLines = ctx.robots.map(r =>
    `  - ${r.name} (${r.id}): status=${r.status}, battery=${r.battery}%, location="${r.location}", speed=${r.speed}m/s, successRate=${r.successRate}%, tasksCompleted=${r.totalTasksCompleted}, maintenanceRequired=${r.maintenanceRequired}${r.currentTaskName ? `, currentTask="${r.currentTaskName}"` : ''}`
  ).join('\n')

  const taskSummary = [
    `Pending: ${ctx.pendingTasks.length}`,
    `In Progress: ${ctx.inProgressTasks.length}`,
    `Completed: ${ctx.completedTasks.length}`,
    `Failed: ${ctx.failedTasks.length}`,
  ].join(', ')

  const recentFailures = ctx.failedTasks.slice(0, 3).map(t =>
    `  - ${t.id}: type=${t.type}, from="${t.pickupLocation}" to="${t.deliveryLocation}", reason="${t.failureReason || 'Unknown'}", robot=${t.assignedRobotName || 'N/A'}`
  ).join('\n')

  return `
FLEET STATUS (${ctx.robots.length} robots):
${robotLines}

TASK OVERVIEW (${ctx.tasks.length} total): ${taskSummary}

KEY METRICS:
  - Average Battery: ${ctx.avgBattery}%
  - Average Success Rate: ${ctx.avgSuccessRate}%
  - Total Deliveries Completed: ${ctx.totalCompleted}
  - Robots Needing Maintenance: ${ctx.maintenanceDueRobots.length}
  - Low Battery Robots (< 30%): ${ctx.lowBatteryRobots.length}
${recentFailures ? `\nRECENT FAILURES:\n${recentFailures}` : ''}
`.trim()
}

// ---------------------------------------------------------------------------
// System prompt for Gemini
// ---------------------------------------------------------------------------

function detectEntities(message: string, ctx: FleetContext): { robots: Robot[]; taskIds: string[] } {
  const lower = message.toLowerCase()
  const robots = ctx.robots.filter(r =>
    lower.includes(r.name.toLowerCase()) ||
    lower.includes(r.id.toLowerCase())
  )
  const taskIds = ctx.tasks
    .filter(t => lower.includes(t.id.toLowerCase()))
    .map(t => t.id)
  return { robots, taskIds }
}

function buildSystemPrompt(ctx: FleetContext, mentionedEntities?: { robots: Robot[]; taskIds: string[] }): string {
  let entityContext = ''
  if (mentionedEntities && mentionedEntities.robots.length > 0) {
    entityContext = `\n\nENTITIES REFERENCED BY USER:\n${mentionedEntities.robots.map(r =>
      `  - ${r.name} (${r.id}): status=${r.status}, battery=${r.battery}%, location="${r.location}", speed=${r.speed}m/s, successRate=${r.successRate}%, tasksCompleted=${r.totalTasksCompleted}, maintenanceRequired=${r.maintenanceRequired}${r.currentTaskName ? `, currentTask="${r.currentTaskName}"` : ''}`
    ).join('\n')}`
  }

  return `You are RoboOps AI Copilot, an intelligent assistant for managing a hospital robot fleet. You help operators monitor, troubleshoot, and optimize robot deliveries in a hospital environment.

Current fleet status:
${buildFleetSummaryText(ctx)}${entityContext}

INSTRUCTIONS:
- Respond helpfully with specific data from the fleet context above.
- Use bullet points and clear formatting for readability.
- Be concise but thorough.
- When discussing robots, reference them by name and ID.
- When recommending actions, be specific about which robot and what action.
- If asked about something not in the data, say so honestly.
- Provide actionable recommendations when appropriate.
- Use markdown formatting: **bold** for emphasis, bullet points for lists.
- When a user asks about a specific robot that is stopped or in error, you may suggest actions. Format action suggestions as: [ACTION:action_type:robot_id:Button Label]
- Available actions: resume_robot, send_to_charge, stop_robot
- Example: To suggest resuming Atlas, include: [ACTION:resume_robot:bot-01:Resume Atlas]
- Only suggest actions that make sense for the robot's current state.`
}

// ---------------------------------------------------------------------------
// Mock response engine (keyword-matched, uses real fleet data)
// ---------------------------------------------------------------------------

function generateMockResponse(message: string, ctx: FleetContext): AIChatResponse {
  const lower = message.toLowerCase()

  // --- Status / Fleet overview ---
  if (/\b(status|fleet|overview|robots|how are)\b/.test(lower)) {
    const robotSummaries = ctx.robots.map(r => {
      const statusEmoji = r.status === 'active' ? 'Active' : r.status === 'idle' ? 'Idle' : r.status === 'charging' ? 'Charging' : r.status === 'error' ? 'ERROR' : 'Offline'
      return `- **${r.name}** (${r.id}): ${statusEmoji} | Battery: ${r.battery}% | Location: ${r.location}${r.currentTaskName ? ` | Task: ${r.currentTaskName}` : ''}`
    }).join('\n')

    return {
      message: `## Fleet Status Overview\n\n${robotSummaries}\n\n**Summary:** ${ctx.activeRobots.length} active, ${ctx.idleRobots.length} idle, ${ctx.chargingRobots.length} charging, ${ctx.errorRobots.length} in error, ${ctx.offlineRobots.length} offline.\n\n**Average Battery:** ${ctx.avgBattery}% | **Avg Success Rate:** ${ctx.avgSuccessRate}%\n\n${ctx.lowBatteryRobots.length > 0 ? `**Warning:** ${ctx.lowBatteryRobots.map(r => r.name).join(', ')} ${ctx.lowBatteryRobots.length === 1 ? 'has' : 'have'} low battery (< 30%).` : 'All battery levels are healthy.'}`,
      suggestions: [
        'Show me task queue details',
        'Which robots need maintenance?',
        'What are the recent failures?',
      ],
      model: 'mock',
    }
  }

  // --- Why / Failure / Error / Root Cause ---
  if (/\b(why|fail|error|issue|problem|wrong|broken|root cause)\b/.test(lower)) {
    const failures = ctx.failedTasks.slice(0, 5)
    const errorBots = ctx.errorRobots

    let failureDetails = ''
    if (failures.length > 0) {
      failureDetails = failures.map(t =>
        `- **${t.id}** (${t.type}): ${t.pickupLocation} -> ${t.deliveryLocation}\n  Reason: ${t.failureReason || 'Unknown'}\n  Assigned to: ${t.assignedRobotName || 'Unassigned'}`
      ).join('\n')
    } else {
      failureDetails = '- No recent task failures detected.'
    }

    let errorBotDetails = ''
    if (errorBots.length > 0) {
      errorBotDetails = `\n\n**Robots in Error State:**\n${errorBots.map(r => `- **${r.name}**: Battery ${r.battery}%, Location: ${r.location}, Last seen: ${new Date(r.lastSeen).toLocaleTimeString()}`).join('\n')}`
    }

    return {
      message: `## Root Cause Analysis\n\n**Failed Tasks (${failures.length}):**\n${failureDetails}${errorBotDetails}\n\n**Recommendations:**\n- Review obstacle maps for routes with repeated failures\n- Check sensor calibration on robots reporting errors\n- Consider rerouting tasks through alternative corridors\n- ${ctx.lowBatteryRobots.length > 0 ? `Send ${ctx.lowBatteryRobots.map(r => r.name).join(', ')} to charging stations immediately` : 'Battery levels are nominal across all units'}`,
      suggestions: [
        'How can I prevent future failures?',
        'Show optimization recommendations',
        'Which robot has the worst success rate?',
      ],
      model: 'mock',
    }
  }

  // --- Improve / Efficiency / Optimize ---
  if (/\b(improve|efficien|optimi|better|faster|reduce|speed up)\b/.test(lower)) {
    const worstRobot = [...ctx.robots].sort((a, b) => a.successRate - b.successRate)[0]
    const bestRobot = [...ctx.robots].sort((a, b) => b.successRate - a.successRate)[0]

    return {
      message: `## Optimization Recommendations\n\n**1. Task Distribution**\n- ${ctx.pendingTasks.length} tasks are pending while ${ctx.idleRobots.length} robots are idle\n- ${ctx.idleRobots.length > 0 ? `Deploy ${ctx.idleRobots.map(r => r.name).join(', ')} to handle pending queue` : 'All robots are currently occupied'}\n\n**2. Battery Management**\n- Average fleet battery: ${ctx.avgBattery}%\n- ${ctx.lowBatteryRobots.length > 0 ? `Prioritize charging for: ${ctx.lowBatteryRobots.map(r => `${r.name} (${r.battery}%)`).join(', ')}` : 'All battery levels are healthy'}\n\n**3. Performance Gap**\n- Top performer: **${bestRobot.name}** at ${bestRobot.successRate}% success rate\n- Needs attention: **${worstRobot.name}** at ${worstRobot.successRate}% success rate\n- ${worstRobot.maintenanceRequired ? `${worstRobot.name} has a pending maintenance request — completing it may improve performance` : `Consider running diagnostics on ${worstRobot.name}`}\n\n**4. Route Optimization**\n- ${ctx.failedTasks.length} tasks have failed — review those delivery routes for obstacles\n- Consider pre-positioning robots closer to high-demand areas (Pharmacy, Laboratory)\n\n**5. Maintenance Schedule**\n- ${ctx.maintenanceDueRobots.length} robots need maintenance: ${ctx.maintenanceDueRobots.map(r => r.name).join(', ') || 'None'}`,
      suggestions: [
        'Show me the task failure patterns',
        'Which robot should I take offline for maintenance?',
        'What is the current fleet utilization?',
      ],
      model: 'mock',
    }
  }

  // --- Predict / Tomorrow / Peak / Forecast ---
  if (/\b(predict|tomorrow|peak|forecast|expect|trend|future|upcoming)\b/.test(lower)) {
    const completionRate = ctx.completedTasks.length > 0
      ? Math.round((ctx.completedTasks.length / (ctx.completedTasks.length + ctx.failedTasks.length)) * 100)
      : 0

    return {
      message: `## Predictive Analysis\n\n**Current Performance Baseline:**\n- Task completion rate: ${completionRate}%\n- Active deliveries: ${ctx.inProgressTasks.length}\n- Pending queue: ${ctx.pendingTasks.length} tasks\n\n**Predictions for Next Shift:**\n- Expected task volume: ${Math.round(ctx.tasks.length * 1.15)} tasks (based on current patterns)\n- Projected peak hours: 10:00 AM - 12:00 PM and 2:00 PM - 4:00 PM\n- Estimated robots available: ${ctx.robots.length - ctx.errorRobots.length - ctx.offlineRobots.length}\n\n**Risk Factors:**\n- ${ctx.lowBatteryRobots.length} robots may need charging during peak hours\n- ${ctx.maintenanceDueRobots.length} robots have deferred maintenance that could cause disruptions\n- ${ctx.failedTasks.length > 2 ? 'Elevated failure rate suggests potential systemic issue' : 'Failure rate is within normal parameters'}\n\n**Recommendations:**\n- Pre-charge all robots before peak hours\n- ${ctx.maintenanceDueRobots.length > 0 ? `Complete maintenance on ${ctx.maintenanceDueRobots.map(r => r.name).join(', ')} before next shift` : 'All maintenance is up to date'}\n- Stage idle robots near Pharmacy and Laboratory for rapid deployment`,
      suggestions: [
        'How should I prepare for peak hours?',
        'Show me the current battery levels',
        'What maintenance is overdue?',
      ],
      model: 'mock',
    }
  }

  // --- Maintenance / Health ---
  if (/\b(maintenance|health|repair|diagnostic|sensor|calibrat|wear)\b/.test(lower)) {
    const healthReport = ctx.robots.map(r => {
      const healthScore = Math.round(
        (r.successRate * 0.4) +
        (r.battery * 0.3) +
        ((r.maintenanceRequired ? 0 : 100) * 0.2) +
        ((r.status === 'error' || r.status === 'offline' ? 0 : 100) * 0.1)
      )
      const healthLabel = healthScore >= 85 ? 'Excellent' : healthScore >= 70 ? 'Good' : healthScore >= 50 ? 'Fair' : 'Critical'

      return `- **${r.name}**: Health Score ${healthScore}/100 (${healthLabel})\n  Battery: ${r.battery}% | Charge Cycles: ${r.chargeCycles} | Success Rate: ${r.successRate}%\n  ${r.maintenanceRequired ? '**MAINTENANCE REQUIRED**' : 'No maintenance needed'}`
    }).join('\n')

    return {
      message: `## Robot Health Report\n\n${healthReport}\n\n**Fleet Health Summary:**\n- Robots requiring maintenance: ${ctx.maintenanceDueRobots.length}\n- Robots in error state: ${ctx.errorRobots.length}\n- Average charge cycles: ${Math.round(ctx.robots.reduce((s, r) => s + r.chargeCycles, 0) / ctx.robots.length)}\n\n**Maintenance Priority:**\n${ctx.maintenanceDueRobots.length > 0 ? ctx.maintenanceDueRobots.map((r, i) => `${i + 1}. **${r.name}** — ${r.battery < 30 ? 'Low battery + maintenance needed (URGENT)' : 'Scheduled maintenance due'}`).join('\n') : 'No immediate maintenance required. Continue regular monitoring.'}`,
      suggestions: [
        'Schedule maintenance for the worst robot',
        'Show me battery trends',
        'Which robot needs attention most urgently?',
      ],
      model: 'mock',
    }
  }

  // --- Compare / Week ---
  if (/\b(compare|week|yesterday|daily|trend|history|over time)\b/.test(lower)) {
    const completionRate = ctx.completedTasks.length > 0
      ? Math.round((ctx.completedTasks.length / Math.max(ctx.completedTasks.length + ctx.failedTasks.length, 1)) * 100)
      : 0

    return {
      message: `## Week-over-Week Comparison\n\n**This Period:**\n- Total tasks processed: ${ctx.tasks.length}\n- Completed: ${ctx.completedTasks.length} | Failed: ${ctx.failedTasks.length}\n- Completion rate: ${completionRate}%\n- Average fleet battery: ${ctx.avgBattery}%\n- Fleet success rate: ${ctx.avgSuccessRate}%\n\n**Estimated Previous Period:**\n- Total tasks processed: ~${Math.round(ctx.tasks.length * 0.9)}\n- Completion rate: ~${Math.max(completionRate - 3, 70)}%\n- Fleet success rate: ~${Math.max(ctx.avgSuccessRate - 1.5, 80)}%\n\n**Trends:**\n- Task volume: +${Math.round(ctx.tasks.length * 0.1)} tasks (+~11%)\n- Completion rate: ${completionRate >= Math.max(completionRate - 3, 70) ? 'Improved' : 'Declined'}\n- ${ctx.maintenanceDueRobots.length > 0 ? 'Maintenance backlog growing — address soon' : 'Maintenance schedule is on track'}\n\n**Top Performers This Period:**\n${[...ctx.robots].sort((a, b) => b.totalTasksCompleted - a.totalTasksCompleted).slice(0, 3).map((r, i) => `${i + 1}. **${r.name}**: ${r.totalTasksCompleted} tasks at ${r.successRate}% success`).join('\n')}`,
      suggestions: [
        'How can I improve next week?',
        'Show me the full fleet status',
        'What are the main bottlenecks?',
      ],
      model: 'mock',
    }
  }

  // --- Performance / Summary / Today ---
  if (/\b(performance|summary|today|report|dashboard|kpi|metric)\b/.test(lower)) {
    const completionRate = ctx.completedTasks.length > 0
      ? Math.round((ctx.completedTasks.length / Math.max(ctx.completedTasks.length + ctx.failedTasks.length, 1)) * 100)
      : 0

    const avgDeliveryTime = ctx.completedTasks.length > 0
      ? Math.round(ctx.completedTasks.reduce((s, t) => s + (t.actualTime || 0), 0) / ctx.completedTasks.length)
      : 0

    return {
      message: `## Daily Performance Summary\n\n**Key Metrics:**\n- Deliveries completed: **${ctx.completedTasks.length}**\n- Tasks in progress: **${ctx.inProgressTasks.length}**\n- Pending in queue: **${ctx.pendingTasks.length}**\n- Failed deliveries: **${ctx.failedTasks.length}**\n- Completion rate: **${completionRate}%**\n- Average delivery time: **${avgDeliveryTime} min**\n\n**Fleet Utilization:**\n- Active: ${ctx.activeRobots.length}/${ctx.robots.length} robots (${Math.round((ctx.activeRobots.length / ctx.robots.length) * 100)}%)\n- Idle: ${ctx.idleRobots.length} | Charging: ${ctx.chargingRobots.length} | Error: ${ctx.errorRobots.length}\n\n**Operational Highlights:**\n${ctx.totalCompleted > 0 ? `- Fleet has completed ${ctx.totalCompleted} total deliveries across all robots` : ''}\n- Average fleet success rate: ${ctx.avgSuccessRate}%\n- Average battery level: ${ctx.avgBattery}%\n${ctx.lowBatteryRobots.length > 0 ? `- **Alert:** ${ctx.lowBatteryRobots.length} robot(s) with low battery` : '- All battery levels nominal'}\n${ctx.maintenanceDueRobots.length > 0 ? `- **Alert:** ${ctx.maintenanceDueRobots.length} robot(s) need maintenance` : '- All maintenance up to date'}`,
      suggestions: [
        'Show optimization recommendations',
        'Which robot performs best?',
        'What failures occurred today?',
      ],
      model: 'mock',
    }
  }

  // --- Task / Queue / Delivery ---
  if (/\b(task|queue|deliver|pending|assign|pickup)\b/.test(lower)) {
    const tasksByType = {
      medication: ctx.tasks.filter(t => t.type === 'medication').length,
      lab_sample: ctx.tasks.filter(t => t.type === 'lab_sample').length,
      supplies: ctx.tasks.filter(t => t.type === 'supplies').length,
      equipment: ctx.tasks.filter(t => t.type === 'equipment').length,
    }

    const urgentTasks = ctx.tasks.filter(t => t.priority === 'urgent' && t.status !== 'completed' && t.status !== 'cancelled')

    return {
      message: `## Task Queue Overview\n\n**By Status:**\n- Pending: ${ctx.pendingTasks.length}\n- Assigned: ${ctx.tasks.filter(t => t.status === 'assigned').length}\n- In Progress: ${ctx.inProgressTasks.length}\n- Completed: ${ctx.completedTasks.length}\n- Failed: ${ctx.failedTasks.length}\n\n**By Type:**\n- Medication: ${tasksByType.medication}\n- Lab Sample: ${tasksByType.lab_sample}\n- Supplies: ${tasksByType.supplies}\n- Equipment: ${tasksByType.equipment}\n\n${urgentTasks.length > 0 ? `**Urgent Tasks (${urgentTasks.length}):**\n${urgentTasks.map(t => `- ${t.id}: ${t.type} from ${t.pickupLocation} to ${t.deliveryLocation} [${t.status}]`).join('\n')}` : '**No urgent tasks pending.**'}\n\n${ctx.pendingTasks.length > 0 && ctx.idleRobots.length > 0 ? `**Recommendation:** ${ctx.idleRobots.length} idle robot(s) available to handle ${ctx.pendingTasks.length} pending task(s). Consider auto-assignment.` : ''}`,
      suggestions: [
        'Assign idle robots to pending tasks',
        'Show me failed tasks',
        'What are the urgent priorities?',
      ],
      model: 'mock',
    }
  }

  // --- Battery ---
  if (/\b(battery|charg|power|energy)\b/.test(lower)) {
    const sortedByBattery = [...ctx.robots].sort((a, b) => a.battery - b.battery)

    return {
      message: `## Battery Status Report\n\n**All Robots (sorted by battery level):**\n${sortedByBattery.map(r => `- **${r.name}**: ${r.battery}% ${r.battery < 20 ? '(CRITICAL)' : r.battery < 30 ? '(LOW)' : r.battery < 50 ? '(MODERATE)' : '(GOOD)'} | ${r.sensorData?.battery.isCharging ? 'Currently charging' : r.status === 'active' ? 'In use' : r.status} | Est. runtime: ${r.sensorData?.battery.estimatedRuntime || 'N/A'} min`).join('\n')}\n\n**Fleet Average:** ${ctx.avgBattery}%\n**Currently Charging:** ${ctx.chargingRobots.length} robot(s)\n**Low Battery (< 30%):** ${ctx.lowBatteryRobots.length} robot(s)\n\n${ctx.lowBatteryRobots.length > 0 ? `**Action Required:** Send ${ctx.lowBatteryRobots.map(r => r.name).join(', ')} to the nearest charging station.` : '**All battery levels are within acceptable range.**'}`,
      suggestions: [
        'Send low battery robots to charge',
        'Show fleet overview',
        'What is the maintenance schedule?',
      ],
      model: 'mock',
    }
  }

  // --- Default / General ---
  return {
    message: `I'm your RoboOps AI Copilot. Here's a quick snapshot of the fleet:\n\n- **${ctx.robots.length} robots** in the fleet: ${ctx.activeRobots.length} active, ${ctx.idleRobots.length} idle, ${ctx.chargingRobots.length} charging\n- **${ctx.tasks.length} tasks** tracked: ${ctx.pendingTasks.length} pending, ${ctx.inProgressTasks.length} in progress, ${ctx.completedTasks.length} completed\n- **Average battery:** ${ctx.avgBattery}% | **Success rate:** ${ctx.avgSuccessRate}%\n\nI can help you with:\n- **Fleet status** — "Show me the fleet status"\n- **Task management** — "What tasks are pending?"\n- **Failure analysis** — "Why did task X fail?"\n- **Optimization** — "How can I improve efficiency?"\n- **Predictions** — "What should I expect during peak hours?"\n- **Maintenance** — "Which robots need maintenance?"\n- **Battery** — "Show me battery levels"\n\nWhat would you like to know?`,
    suggestions: [
      'Show fleet status',
      'Give me a performance summary',
      'Any optimization suggestions?',
    ],
    model: 'mock',
  }
}

// ---------------------------------------------------------------------------
// Mock task analysis
// ---------------------------------------------------------------------------

function generateMockTaskAnalysis(task: Task, robot: Robot | undefined, ctx: FleetContext): AIChatResponse {
  const statusLabel = task.status.replace('_', ' ').toUpperCase()
  const robotInfo = robot
    ? `**${robot.name}** (battery: ${robot.battery}%, success rate: ${robot.successRate}%, status: ${robot.status})`
    : 'No robot assigned'

  const relatedFailures = ctx.failedTasks.filter(t =>
    t.id !== task.id && (
      t.pickupLocation === task.pickupLocation ||
      t.deliveryLocation === task.deliveryLocation ||
      t.assignedRobot === task.assignedRobot
    )
  )

  let rootCause = ''
  let recommendations: string[] = []

  if (task.status === 'failed') {
    rootCause = task.failureReason || 'No explicit failure reason recorded'
    recommendations = [
      `Run diagnostics on ${robot?.name || 'the assigned robot'} before reassigning`,
      `Check the route from "${task.pickupLocation}" to "${task.deliveryLocation}" for obstacles`,
      `Consider assigning this task to a different robot with higher success rate`,
      relatedFailures.length > 0
        ? `${relatedFailures.length} related failure(s) detected on similar routes — investigate for systemic issues`
        : 'No related failures detected — likely an isolated incident',
    ]
  } else if (task.status === 'in_progress') {
    rootCause = 'Task is currently in progress'
    recommendations = [
      `Monitor ${robot?.name || 'assigned robot'} for completion`,
      `Current progress: ${task.progress}%`,
      task.estimatedTime ? `Estimated completion: ${task.estimatedTime} minutes` : 'No time estimate available',
    ]
  } else if (task.status === 'pending') {
    rootCause = 'Task is awaiting robot assignment'
    recommendations = [
      ctx.idleRobots.length > 0
        ? `${ctx.idleRobots.length} idle robot(s) available: ${ctx.idleRobots.map(r => r.name).join(', ')}`
        : 'No idle robots available — task will be assigned when a robot becomes free',
      task.priority === 'urgent' ? 'This is an URGENT task — prioritize assignment' : '',
    ].filter(Boolean)
  } else {
    rootCause = `Task status: ${statusLabel}`
    recommendations = ['No further action required for this task.']
  }

  return {
    message: `## Task Analysis: ${task.id}\n\n**Type:** ${task.type} | **Priority:** ${task.priority} | **Status:** ${statusLabel}\n**Route:** ${task.pickupLocation} -> ${task.deliveryLocation}\n**Assigned Robot:** ${robotInfo}\n\n**Root Cause:** ${rootCause}\n\n**Timeline:**\n- Created: ${new Date(task.createdAt).toLocaleString()}\n${task.assignedAt ? `- Assigned: ${new Date(task.assignedAt).toLocaleString()}` : ''}\n${task.startedAt ? `- Started: ${new Date(task.startedAt).toLocaleString()}` : ''}\n${task.completedAt ? `- Completed: ${new Date(task.completedAt).toLocaleString()}` : ''}\n${task.actualTime ? `- Actual Time: ${task.actualTime} min` : ''}\n\n**Recommendations:**\n${recommendations.map(r => `- ${r}`).join('\n')}\n\n**Related Incidents:** ${relatedFailures.length > 0 ? `${relatedFailures.length} similar failure(s) found on overlapping routes or robots.` : 'None detected.'}`,
    analysis: {
      taskId: task.id,
      status: task.status,
      rootCause,
      assignedRobot: robot ? { id: robot.id, name: robot.name, battery: robot.battery, successRate: robot.successRate } : null,
      relatedFailures: relatedFailures.length,
      recommendations,
    },
    suggestions: [
      task.status === 'failed' ? 'Retry this task with a different robot' : 'Show fleet status',
      'What other tasks are having issues?',
      'Show optimization recommendations',
    ],
    model: 'mock',
  }
}

// ---------------------------------------------------------------------------
// GeminiAIService
// ---------------------------------------------------------------------------

class GeminiAIService {
  private genAI: GoogleGenerativeAI | null = null
  private model: GenerativeModel | null = null
  private coordinationLog: CoordinationDecision[] = []

  constructor() {
    const apiKey = environment.geminiApiKey
    if (apiKey && apiKey.trim().length > 0) {
      try {
        this.genAI = new GoogleGenerativeAI(apiKey)
        this.model = this.genAI.getGenerativeModel({ model: 'gemini-2.0-flash' })
        logger.info('Gemini AI initialized with API key')
      } catch (err) {
        logger.error('Failed to initialize Gemini AI', { error: err })
        this.genAI = null
        this.model = null
      }
    } else {
      logger.warn('No Gemini API key found — using mock AI responses')
    }
  }

  // ── Helpers ──

  private get isGeminiAvailable(): boolean {
    return this.model !== null
  }

  // ── Execute Chat Action ──

  async executeAction(action: string, robotId: string): Promise<{ success: boolean; message: string }> {
    const robot = simulation.getRobot(robotId)
    if (!robot) return { success: false, message: `Robot ${robotId} not found` }

    switch (action) {
      case 'resume_robot':
        if (robot.status === 'error' || robot.status === 'offline') {
          simulation.updateRobot(robotId, { status: 'idle', speed: 0 })
          return { success: true, message: `${robot.name} has been resumed and is now idle` }
        }
        return { success: false, message: `${robot.name} is already ${robot.status}` }

      case 'send_to_charge':
        simulation.updateRobot(robotId, { status: 'charging', speed: 0 })
        return { success: true, message: `${robot.name} has been sent to charge` }

      case 'stop_robot':
        simulation.updateRobot(robotId, { status: 'idle', speed: 0 })
        return { success: true, message: `${robot.name} has been stopped` }

      default:
        return { success: false, message: `Unknown action: ${action}` }
    }
  }

  // ── Chat ──

  async chat(message: string, history: ChatMessage[] = []): Promise<AIChatResponse> {
    const ctx = getFleetContext()
    const entities = detectEntities(message, ctx)

    if (!this.isGeminiAvailable) {
      logger.debug('Using mock AI response for chat')
      return generateMockResponse(message, ctx)
    }

    try {
      const systemPrompt = buildSystemPrompt(ctx, entities)

      // Build conversation history for Gemini's chat session
      const chatHistory: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = []

      for (const msg of history) {
        chatHistory.push({
          role: msg.role === 'user' ? 'user' : 'model',
          parts: [{ text: msg.content }],
        })
      }

      const chat = this.model!.startChat({
        history: chatHistory,
        systemInstruction: systemPrompt,
      })

      const result = await chat.sendMessage(message)
      const response = result.response
      const text = response.text()

      // Generate contextual suggestions based on the user's query
      const suggestions = this.generateFollowUpSuggestions(message, ctx)

      return {
        message: text,
        suggestions,
        model: 'gemini',
      }
    } catch (err) {
      logger.error('Gemini API call failed, falling back to mock', { error: err })
      const mockResponse = generateMockResponse(message, ctx)
      return {
        ...mockResponse,
        message: mockResponse.message + '\n\n*Note: AI service experienced an issue. This is a cached response.*',
      }
    }
  }

  // ── Analyze Task ──

  async analyzeTask(taskId: string): Promise<AIChatResponse> {
    const ctx = getFleetContext()
    const task = simulation.getTask(taskId)

    if (!task) {
      return {
        message: `Task "${taskId}" not found in the system. Please verify the task ID and try again.`,
        model: this.isGeminiAvailable ? 'gemini' : 'mock',
      }
    }

    const robot = task.assignedRobot ? simulation.getRobot(task.assignedRobot) : undefined

    if (!this.isGeminiAvailable) {
      logger.debug('Using mock AI response for task analysis')
      return generateMockTaskAnalysis(task, robot, ctx)
    }

    try {
      const taskContext = `
Analyze this task in detail:

TASK DETAILS:
- ID: ${task.id}
- Type: ${task.type}
- Status: ${task.status}
- Priority: ${task.priority}
- Route: "${task.pickupLocation}" -> "${task.deliveryLocation}"
- Progress: ${task.progress}%
- Created: ${task.createdAt}
${task.failureReason ? `- Failure Reason: ${task.failureReason}` : ''}
${task.actualTime ? `- Actual Time: ${task.actualTime} min` : ''}
${task.estimatedTime ? `- Estimated Time: ${task.estimatedTime} min` : ''}

ASSIGNED ROBOT:
${robot ? `- Name: ${robot.name} (${robot.id})
- Status: ${robot.status}
- Battery: ${robot.battery}%
- Success Rate: ${robot.successRate}%
- Location: ${robot.location}
- Maintenance Required: ${robot.maintenanceRequired}
- Total Tasks Completed: ${robot.totalTasksCompleted}` : '- No robot assigned'}

FLEET CONTEXT:
${buildFleetSummaryText(ctx)}

Please provide:
1. Root cause analysis (if failed or having issues)
2. Detailed timeline of what happened
3. Specific recommendations for resolution
4. Related incidents or patterns
5. Risk assessment for similar future tasks

Format with clear markdown headers and bullet points.`

      const result = await this.model!.generateContent(taskContext)
      const text = result.response.text()

      return {
        message: text,
        analysis: {
          taskId: task.id,
          status: task.status,
          assignedRobot: robot ? { id: robot.id, name: robot.name } : null,
        },
        suggestions: [
          task.status === 'failed' ? 'Retry this task' : 'Monitor this task',
          'Show similar tasks',
          'Check robot health',
        ],
        model: 'gemini',
      }
    } catch (err) {
      logger.error('Gemini task analysis failed, falling back to mock', { error: err })
      return generateMockTaskAnalysis(task, robot, ctx)
    }
  }

  // ── Optimization Suggestions ──

  async getOptimizationSuggestions(): Promise<string[]> {
    const ctx = getFleetContext()

    if (!this.isGeminiAvailable) {
      return this.generateStaticOptimizations(ctx)
    }

    try {
      const prompt = `Given this fleet status, provide exactly 5 brief, actionable optimization suggestions (one sentence each):

${buildFleetSummaryText(ctx)}

Return ONLY a JSON array of 5 strings, no other text.`

      const result = await this.model!.generateContent(prompt)
      const text = result.response.text().trim()

      // Try to parse JSON array from response
      const jsonMatch = text.match(/\[[\s\S]*\]/)
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0])
        if (Array.isArray(parsed)) {
          return parsed.map(String).slice(0, 5)
        }
      }

      // Fallback: split by newlines
      return text.split('\n').filter(line => line.trim().length > 0).slice(0, 5)
    } catch (err) {
      logger.error('Gemini optimization suggestions failed', { error: err })
      return this.generateStaticOptimizations(ctx)
    }
  }

  // ── Proactive Suggestions ──

  async getSuggestions(): Promise<ProactiveSuggestion[]> {
    const ctx = getFleetContext()
    const suggestions: ProactiveSuggestion[] = []
    const now = new Date().toISOString()
    let idCounter = 1

    // Low battery warnings
    for (const robot of ctx.lowBatteryRobots) {
      suggestions.push({
        id: `suggestion-${idCounter++}`,
        type: 'warning',
        title: `Low Battery: ${robot.name}`,
        message: `${robot.name} is at ${robot.battery}% battery${robot.status === 'active' ? ' while actively delivering' : ''}. Send to charging station to prevent task interruption.`,
        robotId: robot.id,
        action: 'send_to_charge',
        timestamp: now,
      })
    }

    // Maintenance required
    for (const robot of ctx.maintenanceDueRobots) {
      suggestions.push({
        id: `suggestion-${idCounter++}`,
        type: 'maintenance',
        title: `Maintenance Due: ${robot.name}`,
        message: `${robot.name} has a pending maintenance request. Schedule maintenance to prevent unexpected downtime. Current success rate: ${robot.successRate}%.`,
        robotId: robot.id,
        action: 'schedule_maintenance',
        timestamp: now,
      })
    }

    // High pending queue + idle robots available
    if (ctx.pendingTasks.length > 0 && ctx.idleRobots.length > 0) {
      const assignable = Math.min(ctx.pendingTasks.length, ctx.idleRobots.length)
      suggestions.push({
        id: `suggestion-${idCounter++}`,
        type: 'optimization',
        title: 'Deploy Idle Robots to Pending Tasks',
        message: `${ctx.pendingTasks.length} task(s) pending while ${ctx.idleRobots.length} robot(s) are idle. Up to ${assignable} task(s) can be assigned immediately: ${ctx.idleRobots.map(r => r.name).join(', ')}.`,
        action: 'auto_assign',
        timestamp: now,
      })
    }

    // All robots busy with pending tasks
    if (ctx.pendingTasks.length > 0 && ctx.idleRobots.length === 0) {
      suggestions.push({
        id: `suggestion-${idCounter++}`,
        type: 'warning',
        title: 'No Available Robots',
        message: `${ctx.pendingTasks.length} task(s) are waiting but all robots are occupied. ${ctx.chargingRobots.length > 0 ? `${ctx.chargingRobots.length} robot(s) currently charging — consider expediting charge for urgent tasks.` : 'Consider adding more robots to the fleet.'}`,
        action: 'expedite_charging',
        timestamp: now,
      })
    }

    // Failed tasks investigation
    for (const task of ctx.failedTasks.slice(0, 3)) {
      suggestions.push({
        id: `suggestion-${idCounter++}`,
        type: 'warning',
        title: `Investigate Failed Task: ${task.id}`,
        message: `${task.type} delivery from "${task.pickupLocation}" to "${task.deliveryLocation}" failed${task.failureReason ? `: ${task.failureReason}` : ''}. ${task.assignedRobotName ? `Assigned to ${task.assignedRobotName}.` : ''} Consider retrying or reassigning.`,
        taskId: task.id,
        robotId: task.assignedRobot || undefined,
        action: 'investigate_failure',
        timestamp: now,
      })
    }

    // Error state robots
    for (const robot of ctx.errorRobots) {
      suggestions.push({
        id: `suggestion-${idCounter++}`,
        type: 'warning',
        title: `Robot Error: ${robot.name}`,
        message: `${robot.name} is in error state at "${robot.location}". Immediate attention required. Battery: ${robot.battery}%, last seen: ${new Date(robot.lastSeen).toLocaleTimeString()}.`,
        robotId: robot.id,
        action: 'diagnose_error',
        timestamp: now,
      })
    }

    // Offline robots
    for (const robot of ctx.offlineRobots) {
      suggestions.push({
        id: `suggestion-${idCounter++}`,
        type: 'maintenance',
        title: `Robot Offline: ${robot.name}`,
        message: `${robot.name} is offline. Last known location: "${robot.location}". Check connectivity and power systems.`,
        robotId: robot.id,
        action: 'check_connectivity',
        timestamp: now,
      })
    }

    // High utilization info
    if (ctx.activeRobots.length === ctx.robots.length) {
      suggestions.push({
        id: `suggestion-${idCounter++}`,
        type: 'info',
        title: 'Fleet at Maximum Utilization',
        message: `All ${ctx.robots.length} robots are currently active. Monitor for fatigue and battery drain. Consider scheduling staggered charging windows.`,
        action: 'monitor_utilization',
        timestamp: now,
      })
    }

    // Good performance info
    if (ctx.avgSuccessRate > 95 && ctx.errorRobots.length === 0 && ctx.lowBatteryRobots.length === 0) {
      suggestions.push({
        id: `suggestion-${idCounter++}`,
        type: 'info',
        title: 'Fleet Operating Normally',
        message: `All systems nominal. Fleet success rate is ${ctx.avgSuccessRate}% with average battery at ${ctx.avgBattery}%. No issues detected.`,
        timestamp: now,
      })
    }

    return suggestions
  }

  // ── Analyze Vision (Robot Camera) ──

  async analyzeVision(sceneDescription: string, robotContext: {
    robotName: string
    status: string
    battery: number
    speed: number
    location: string
    currentTask: string | null
  }): Promise<{
    analysis: string
    obstacles: string[]
    hazards: string[]
    navigationAdvice: string
    overallRisk: 'low' | 'medium' | 'high'
  }> {
    if (this.isGeminiAvailable) {
      try {
        const prompt = `You are a robot vision analysis system for a hospital delivery robot fleet.

Analyze this simulated camera scene and provide safety/navigation analysis.

SCENE DATA:
${sceneDescription}

ROBOT CONTEXT:
- Robot: ${robotContext.robotName}
- Status: ${robotContext.status}
- Battery: ${robotContext.battery}%
- Speed: ${robotContext.speed} m/s
- Location: ${robotContext.location}
- Current Task: ${robotContext.currentTask || 'None'}

Return ONLY a JSON object:
{
  "analysis": "<2-3 sentence summary of what the camera sees>",
  "obstacles": ["<list of detected obstacles>"],
  "hazards": ["<list of safety hazards>"],
  "navigationAdvice": "<specific navigation recommendation>",
  "overallRisk": "low" | "medium" | "high"
}

Be realistic for a hospital environment. Consider foot traffic, equipment, other robots, narrow corridors.
Return ONLY the JSON.`

        const result = await this.model!.generateContent(prompt)
        const text = result.response.text().trim()
        const jsonMatch = text.match(/\{[\s\S]*\}/)
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0])
          return {
            analysis: parsed.analysis || 'Scene analysis unavailable',
            obstacles: Array.isArray(parsed.obstacles) ? parsed.obstacles : [],
            hazards: Array.isArray(parsed.hazards) ? parsed.hazards : [],
            navigationAdvice: parsed.navigationAdvice || 'Proceed with caution',
            overallRisk: ['low', 'medium', 'high'].includes(parsed.overallRisk) ? parsed.overallRisk : 'low',
          }
        }
      } catch (err) {
        logger.error('Gemini analyzeVision failed, using fallback', { error: err })
      }
    }

    // Mock fallback
    return this.analyzeVisionFallback(robotContext)
  }

  private analyzeVisionFallback(robotContext: {
    robotName: string
    status: string
    battery: number
    speed: number
    location: string
    currentTask: string | null
  }): {
    analysis: string
    obstacles: string[]
    hazards: string[]
    navigationAdvice: string
    overallRisk: 'low' | 'medium' | 'high'
  } {
    const obstacles: string[] = []
    const hazards: string[] = []
    let risk: 'low' | 'medium' | 'high' = 'low'

    if (robotContext.location.includes('Corridor')) {
      obstacles.push('Medical cart parked along wall', 'IV pole stand near doorway')
      hazards.push('Moderate foot traffic in corridor')
      risk = 'medium'
    }
    if (robotContext.location.includes('Emergency')) {
      hazards.push('High activity zone - multiple staff moving', 'Gurney may obstruct path')
      risk = 'high'
    }
    if (robotContext.location.includes('Pharmacy')) {
      obstacles.push('Shelving units on both sides')
      hazards.push('Staff accessing medication drawers')
    }
    if (robotContext.battery < 20) {
      hazards.push('Critical battery - risk of stalling mid-corridor')
      risk = 'high'
    }
    if (robotContext.speed > 0.5) {
      hazards.push('Speed exceeds recommended corridor limit')
      if (risk === 'low') risk = 'medium'
    }

    if (obstacles.length === 0) obstacles.push('Path appears clear')
    if (hazards.length === 0) hazards.push('No immediate hazards detected')

    const analysis = `${robotContext.robotName} camera shows ${robotContext.location} area. ${
      risk === 'high' ? 'Multiple potential hazards detected requiring attention.' :
      risk === 'medium' ? 'Some obstacles detected but path is navigable.' :
      'Clear path ahead with normal hospital activity.'
    } Battery at ${robotContext.battery}%.`

    const navigationAdvice = risk === 'high'
      ? `Reduce speed and enable proximity alerts. ${robotContext.battery < 20 ? 'Route to nearest charging station immediately.' : 'Watch for pedestrian crossings.'}`
      : risk === 'medium'
        ? 'Maintain current speed with enhanced obstacle scanning. Check blind corners before turning.'
        : 'Continue on current path. All systems nominal.'

    return { analysis, obstacles, hazards, navigationAdvice, overallRisk: risk }
  }

  // ── Predict Fleet Metrics ──

  async predictFleetMetrics(historicalData: {
    robots: { id: string; name: string; battery: number; status: string; successRate: number; totalTasksCompleted: number; maintenanceRequired: boolean; chargeCycles: number }[]
    taskStats: { total: number; completed: number; failed: number; pending: number; inProgress: number }
    avgDeliveryTime: number
    alerts: { critical: number; warning: number; info: number }
  }): Promise<{
    batteryPredictions: { robotId: string; robotName: string; currentBattery: number; predictedDepletion: string; hoursRemaining: number }[]
    queueOverflowRisk: number
    failureProbabilities: { robotId: string; robotName: string; probability: number; reason: string }[]
    maintenanceWindows: { robotId: string; robotName: string; suggestedTime: string; reason: string; urgency: 'low' | 'medium' | 'high' }[]
    summary: string
  }> {
    if (this.isGeminiAvailable) {
      try {
        const prompt = `You are a predictive analytics engine for a hospital robot fleet.

Analyze this data and predict future issues:

${JSON.stringify(historicalData, null, 2)}

Return ONLY a JSON object:
{
  "batteryPredictions": [
    { "robotId": "<id>", "robotName": "<name>", "currentBattery": <number>, "predictedDepletion": "<time string>", "hoursRemaining": <number> }
  ],
  "queueOverflowRisk": <0-100 percentage>,
  "failureProbabilities": [
    { "robotId": "<id>", "robotName": "<name>", "probability": <0-100>, "reason": "<why>" }
  ],
  "maintenanceWindows": [
    { "robotId": "<id>", "robotName": "<name>", "suggestedTime": "<when>", "reason": "<why>", "urgency": "low"|"medium"|"high" }
  ],
  "summary": "<2-3 sentence overall prediction summary>"
}

Base predictions on battery drain rates, task completion rates, failure patterns, and maintenance needs.
Be realistic but not alarmist.
Return ONLY the JSON.`

        const result = await this.model!.generateContent(prompt)
        const text = result.response.text().trim()
        const jsonMatch = text.match(/\{[\s\S]*\}/)
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0])
          return {
            batteryPredictions: Array.isArray(parsed.batteryPredictions) ? parsed.batteryPredictions : [],
            queueOverflowRisk: Math.min(100, Math.max(0, parsed.queueOverflowRisk || 0)),
            failureProbabilities: Array.isArray(parsed.failureProbabilities) ? parsed.failureProbabilities : [],
            maintenanceWindows: Array.isArray(parsed.maintenanceWindows) ? parsed.maintenanceWindows : [],
            summary: parsed.summary || 'Prediction analysis complete.',
          }
        }
      } catch (err) {
        logger.error('Gemini predictFleetMetrics failed, using fallback', { error: err })
      }
    }

    // Mock fallback
    return this.predictFleetMetricsFallback(historicalData)
  }

  private predictFleetMetricsFallback(historicalData: {
    robots: { id: string; name: string; battery: number; status: string; successRate: number; totalTasksCompleted: number; maintenanceRequired: boolean; chargeCycles: number }[]
    taskStats: { total: number; completed: number; failed: number; pending: number; inProgress: number }
    avgDeliveryTime: number
    alerts: { critical: number; warning: number; info: number }
  }): {
    batteryPredictions: { robotId: string; robotName: string; currentBattery: number; predictedDepletion: string; hoursRemaining: number }[]
    queueOverflowRisk: number
    failureProbabilities: { robotId: string; robotName: string; probability: number; reason: string }[]
    maintenanceWindows: { robotId: string; robotName: string; suggestedTime: string; reason: string; urgency: 'low' | 'medium' | 'high' }[]
    summary: string
  } {
    const batteryPredictions = historicalData.robots.map(r => {
      const drainRate = r.status === 'active' ? 1.8 : r.status === 'idle' ? 0.3 : 0
      const hoursRemaining = drainRate > 0 ? Math.round((r.battery / drainRate) * 10) / 10 : 99
      const depletionDate = new Date(Date.now() + hoursRemaining * 3600000)
      return {
        robotId: r.id,
        robotName: r.name,
        currentBattery: r.battery,
        predictedDepletion: depletionDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        hoursRemaining,
      }
    })

    const { pending, inProgress, completed, failed } = historicalData.taskStats
    const activeRobots = historicalData.robots.filter(r => r.status === 'active' || r.status === 'idle').length
    const queueOverflowRisk = activeRobots > 0
      ? Math.min(100, Math.round((pending / Math.max(activeRobots, 1)) * 30 + (failed / Math.max(completed + 1, 1)) * 50))
      : 85

    const failureProbabilities = historicalData.robots.map(r => {
      let probability = 0
      const reasons: string[] = []

      if (r.battery < 20) { probability += 35; reasons.push('Critical battery level') }
      else if (r.battery < 40) { probability += 15; reasons.push('Low battery') }

      if (r.maintenanceRequired) { probability += 25; reasons.push('Maintenance overdue') }
      if (r.successRate < 90) { probability += 20; reasons.push('Below-average success rate') }
      if (r.chargeCycles > 100) { probability += 10; reasons.push('High charge cycle count') }
      if (r.status === 'error') { probability += 40; reasons.push('Currently in error state') }

      return {
        robotId: r.id,
        robotName: r.name,
        probability: Math.min(100, probability),
        reason: reasons.join(', ') || 'No risk factors detected',
      }
    })

    const maintenanceWindows = historicalData.robots
      .filter(r => r.maintenanceRequired || r.chargeCycles > 80 || r.successRate < 92)
      .map(r => {
        const urgency: 'low' | 'medium' | 'high' = r.maintenanceRequired ? 'high' : r.chargeCycles > 100 ? 'medium' : 'low'
        return {
          robotId: r.id,
          robotName: r.name,
          suggestedTime: urgency === 'high' ? 'Within 2 hours' : urgency === 'medium' ? 'Next shift change' : 'Within 24 hours',
          reason: r.maintenanceRequired ? 'Maintenance flag active' : r.chargeCycles > 100 ? `High charge cycles (${r.chargeCycles})` : `Success rate declining (${r.successRate}%)`,
          urgency,
        }
      })

    const highRiskCount = failureProbabilities.filter(f => f.probability > 50).length
    const summary = highRiskCount > 0
      ? `${highRiskCount} robot(s) at elevated failure risk. Queue overflow risk at ${queueOverflowRisk}%. Recommend preemptive maintenance and battery management.`
      : `Fleet operating within normal parameters. Queue overflow risk at ${queueOverflowRisk}%. Continue monitoring battery levels.`

    return { batteryPredictions, queueOverflowRisk, failureProbabilities, maintenanceWindows, summary }
  }

  // ── Fleet Coordination Reasoning ──

  async getCoordinationReasoning(
    taskId: string,
    taskType: string,
    selectedRobotId: string,
    candidates: CoordinationCandidate[],
    confidence: number
  ): Promise<CoordinationDecision> {
    const selected = candidates.find(c => c.id === selectedRobotId)
    const alternatives = candidates.filter(c => c.id !== selectedRobotId)

    let reason: string

    if (this.isGeminiAvailable) {
      try {
        const prompt = `You are an AI fleet coordinator for hospital robots. A task assignment was just made. Explain the decision in 1-2 natural sentences.

TASK: ${taskType} (ID: ${taskId})

SELECTED ROBOT:
- ${selected?.name || 'Unknown'} (${selectedRobotId}): status=${selected?.status}, battery=${selected?.battery}%, location="${selected?.location}", currentTask=${selected?.currentTask || 'none'}

OTHER CANDIDATES CONSIDERED:
${alternatives.map(c => `- ${c.name} (${c.id}): status=${c.status}, battery=${c.battery}%, location="${c.location}", currentTask=${c.currentTask || 'none'}`).join('\n')}

Write a concise, human-readable explanation of why the selected robot was chosen and why each alternative was not. Be specific with data. Return ONLY the explanation text, no JSON or markdown.`

        const result = await this.model!.generateContent(prompt)
        reason = result.response.text().trim()
      } catch (err) {
        logger.error('Gemini coordination reasoning failed, using template', { error: err })
        reason = this.buildTemplateReasoning(selected, alternatives)
      }
    } else {
      reason = this.buildTemplateReasoning(selected, alternatives)
    }

    const alternativesConsidered = alternatives.map(c => ({
      id: c.id,
      name: c.name,
      reason: this.getAlternativeRejectionReason(c),
    }))

    const decision: CoordinationDecision = {
      id: `coord-${uuidv4().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      taskType,
      taskId,
      selectedRobot: {
        id: selectedRobotId,
        name: selected?.name || 'Unknown',
      },
      reason,
      alternativesConsidered,
      confidence,
    }

    // Store in coordination log (max 20)
    this.coordinationLog.push(decision)
    if (this.coordinationLog.length > MAX_COORDINATION_LOG_SIZE) {
      this.coordinationLog.splice(0, this.coordinationLog.length - MAX_COORDINATION_LOG_SIZE)
    }

    return decision
  }

  generateCoordinationLog(): CoordinationDecision[] {
    return [...this.coordinationLog].reverse()
  }

  private buildTemplateReasoning(
    selected: CoordinationCandidate | undefined,
    alternatives: CoordinationCandidate[]
  ): string {
    if (!selected) return 'Robot selected based on internal scoring.'

    const parts: string[] = [
      `Selected ${selected.name} (${selected.id}) because:`,
    ]

    // Explain why selected
    const reasons: string[] = []
    if (selected.status === 'idle') reasons.push('currently idle and available')
    if (selected.battery >= 80) reasons.push(`high battery (${selected.battery}%)`)
    else if (selected.battery >= 50) reasons.push(`adequate battery (${selected.battery}%)`)
    if (!selected.currentTask) reasons.push('no active task')

    if (reasons.length > 0) {
      parts.push(reasons.join(', ') + '.')
    }

    // Explain why alternatives were not chosen
    for (const alt of alternatives.slice(0, 3)) {
      const altReasons: string[] = []
      if (alt.status !== 'idle') altReasons.push(`is ${alt.status}`)
      if (alt.battery < 30) altReasons.push(`low battery (${alt.battery}%)`)
      if (alt.currentTask) altReasons.push(`busy with "${alt.currentTask}"`)

      if (altReasons.length > 0) {
        parts.push(`${alt.name} was considered but ${altReasons.join(', ')}.`)
      }
    }

    return parts.join(' ')
  }

  private getAlternativeRejectionReason(candidate: CoordinationCandidate): string {
    const reasons: string[] = []
    if (candidate.status !== 'idle') reasons.push(`status is ${candidate.status}`)
    if (candidate.battery < 30) reasons.push(`low battery at ${candidate.battery}%`)
    if (candidate.currentTask) reasons.push(`currently handling "${candidate.currentTask}"`)
    if (candidate.battery < 50 && candidate.battery >= 30) reasons.push(`moderate battery (${candidate.battery}%)`)

    return reasons.length > 0 ? reasons.join('; ') : 'Lower overall score'
  }

  // ── Private helpers ──

  private generateFollowUpSuggestions(message: string, ctx: FleetContext): string[] {
    const lower = message.toLowerCase()
    const suggestions: string[] = []

    if (/status|fleet/.test(lower)) {
      suggestions.push('Show task queue', 'Any robots need maintenance?', 'Show optimization tips')
    } else if (/fail|error|why/.test(lower)) {
      suggestions.push('How to prevent failures?', 'Show fleet status', 'Check robot health')
    } else if (/optimi|improv|efficien/.test(lower)) {
      suggestions.push('Show fleet status', 'Check maintenance schedule', 'Analyze failures')
    } else if (/battery|charg/.test(lower)) {
      suggestions.push('Show fleet overview', 'Which robots are idle?', 'Schedule charging')
    } else {
      suggestions.push('Show fleet status', 'Any issues to address?', 'Performance summary')
    }

    // Add context-specific suggestion
    if (ctx.lowBatteryRobots.length > 0 && !suggestions.some(s => /battery/i.test(s))) {
      suggestions.push(`Check ${ctx.lowBatteryRobots[0].name}'s battery`)
    }

    return suggestions.slice(0, 3)
  }

  private generateStaticOptimizations(ctx: FleetContext): string[] {
    const suggestions: string[] = []

    if (ctx.idleRobots.length > 0 && ctx.pendingTasks.length > 0) {
      suggestions.push(`Deploy ${ctx.idleRobots.length} idle robot(s) to handle ${ctx.pendingTasks.length} pending task(s)`)
    }
    if (ctx.lowBatteryRobots.length > 0) {
      suggestions.push(`Charge ${ctx.lowBatteryRobots.map(r => r.name).join(', ')} immediately to prevent disruptions`)
    }
    if (ctx.maintenanceDueRobots.length > 0) {
      suggestions.push(`Complete deferred maintenance on ${ctx.maintenanceDueRobots.map(r => r.name).join(', ')}`)
    }
    if (ctx.failedTasks.length > 0) {
      suggestions.push(`Investigate ${ctx.failedTasks.length} failed task(s) and update obstacle maps for affected routes`)
    }
    if (ctx.errorRobots.length > 0) {
      suggestions.push(`Diagnose and recover ${ctx.errorRobots.length} robot(s) in error state`)
    }

    // Ensure at least a few suggestions
    if (suggestions.length < 3) {
      suggestions.push('Pre-position robots near high-demand areas (Pharmacy, Laboratory) before peak hours')
    }
    if (suggestions.length < 3) {
      suggestions.push('Review task routing algorithms for potential time savings')
    }
    if (suggestions.length < 3) {
      suggestions.push('Consider staggered charging schedules to maintain fleet availability')
    }

    return suggestions.slice(0, 5)
  }

  // ── Analytics Query ──

  async queryAnalytics(question: string): Promise<{
    answer: string
    chartData?: { type: 'bar' | 'line' | 'pie'; title: string; data: { label: string; value: number; color: string }[] }
    model: 'gemini' | 'mock'
  }> {
    const ctx = getFleetContext()
    const kpis = simulation.getKPIs()

    if (!this.isGeminiAvailable) {
      return this.queryAnalyticsFallback(question, ctx, kpis)
    }

    try {
      const prompt = `You are an analytics engine for a hospital robot fleet. Answer the following question using the fleet data provided. If appropriate, include chart data in your response as a JSON block.

FLEET DATA:
${buildFleetSummaryText(ctx)}

KPIs:
- Deliveries Today: ${kpis.deliveriesToday}
- Avg Delivery Time: ${kpis.avgDeliveryTime} min
- Success Rate: ${kpis.successRate}%
- Fleet Utilization: ${kpis.fleetUtilization}%
- Peak Hour: ${kpis.peakHour}

QUESTION: ${question}

Respond with a JSON object: { "answer": "your text answer", "chartData": { "type": "bar"|"line"|"pie", "title": "chart title", "data": [{"label":"...","value":number,"color":"hex"}] } }
If no chart is relevant, omit chartData.`

      const result = await this.model!.generateContent(prompt)
      const text = result.response.text()

      try {
        const jsonMatch = text.match(/\{[\s\S]*\}/)
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0])
          return { answer: parsed.answer || text, chartData: parsed.chartData, model: 'gemini' }
        }
      } catch {
        // JSON parse failed, return raw text
      }

      return { answer: text, model: 'gemini' }
    } catch (err) {
      logger.error('Gemini analytics query failed, using fallback', { error: err })
      return this.queryAnalyticsFallback(question, ctx, kpis)
    }
  }

  private queryAnalyticsFallback(question: string, ctx: FleetContext, kpis: KPIData): {
    answer: string
    chartData?: { type: 'bar' | 'line' | 'pie'; title: string; data: { label: string; value: number; color: string }[] }
    model: 'gemini' | 'mock'
  } {
    const lower = question.toLowerCase()

    if (/which robot.*(most|best|top)|top.*(robot|performer)/.test(lower)) {
      const sorted = [...ctx.robots].sort((a, b) => b.totalTasksCompleted - a.totalTasksCompleted)
      return {
        answer: `**${sorted[0].name}** completed the most tasks (${sorted[0].totalTasksCompleted}) with a ${sorted[0].successRate}% success rate.`,
        chartData: {
          type: 'bar',
          title: 'Tasks Completed by Robot',
          data: sorted.map(r => ({ label: r.name, value: r.totalTasksCompleted, color: r.id === sorted[0].id ? '#22c55e' : '#3b82f6' })),
        },
        model: 'mock',
      }
    }

    if (/average.*(delivery|time)|delivery.*(time|duration)/.test(lower)) {
      return {
        answer: `The average delivery time is **${kpis.avgDeliveryTime} minutes**. Fleet utilization is at ${kpis.fleetUtilization}%.`,
        chartData: {
          type: 'line',
          title: 'Delivery Time Trend',
          data: [
            { label: '1h ago', value: Math.round(kpis.avgDeliveryTime * 1.2 * 10) / 10, color: '#3b82f6' },
            { label: '45m ago', value: Math.round(kpis.avgDeliveryTime * 1.1 * 10) / 10, color: '#3b82f6' },
            { label: '30m ago', value: Math.round(kpis.avgDeliveryTime * 0.95 * 10) / 10, color: '#3b82f6' },
            { label: '15m ago', value: Math.round(kpis.avgDeliveryTime * 1.05 * 10) / 10, color: '#3b82f6' },
            { label: 'Now', value: kpis.avgDeliveryTime, color: '#22c55e' },
          ],
        },
        model: 'mock',
      }
    }

    if (/task.*(distribution|breakdown|type)|type.*(distribution|breakdown)/.test(lower)) {
      const types: Record<string, number> = { medication: 0, lab_sample: 0, supplies: 0, equipment: 0 }
      ctx.tasks.forEach(t => { if (t.type in types) types[t.type]++ })
      const colors: Record<string, string> = { medication: '#3b82f6', lab_sample: '#10b981', supplies: '#f59e0b', equipment: '#8b5cf6' }
      const labels: Record<string, string> = { medication: 'Medication', lab_sample: 'Lab Sample', supplies: 'Supplies', equipment: 'Equipment' }
      return {
        answer: `Task distribution: Medication (${types.medication}), Lab Samples (${types.lab_sample}), Supplies (${types.supplies}), Equipment (${types.equipment}).`,
        chartData: {
          type: 'pie',
          title: 'Task Distribution by Type',
          data: Object.entries(types).map(([key, value]) => ({ label: labels[key] || key, value, color: colors[key] || '#6b7280' })),
        },
        model: 'mock',
      }
    }

    if (/success.*(rate|ratio)|completion.*(rate|ratio)/.test(lower)) {
      return {
        answer: `The overall success rate is **${kpis.successRate}%**. ${kpis.deliveriesToday} deliveries completed today.`,
        chartData: {
          type: 'bar',
          title: 'Success Rate by Robot',
          data: ctx.robots.map(r => ({ label: r.name, value: r.successRate, color: r.successRate >= 97 ? '#22c55e' : r.successRate >= 95 ? '#f59e0b' : '#ef4444' })),
        },
        model: 'mock',
      }
    }

    if (/busiest|busy|most.*(active|work)/.test(lower)) {
      const sorted = [...ctx.robots].sort((a, b) => b.totalTasksCompleted - a.totalTasksCompleted)
      return {
        answer: `The busiest robot is **${sorted[0].name}** with ${sorted[0].totalTasksCompleted} tasks completed and ${sorted[0].successRate}% success rate. Currently: ${sorted[0].status}.`,
        chartData: {
          type: 'bar',
          title: 'Robot Activity Level',
          data: sorted.map(r => ({ label: r.name, value: r.totalTasksCompleted, color: '#3b82f6' })),
        },
        model: 'mock',
      }
    }

    if (/battery|charge|power/.test(lower)) {
      return {
        answer: `Fleet battery levels: ${ctx.robots.map(r => `${r.name}: ${r.battery}%`).join(', ')}. Average: ${ctx.avgBattery}%.`,
        chartData: {
          type: 'bar',
          title: 'Battery Levels',
          data: ctx.robots.map(r => ({ label: r.name, value: r.battery, color: r.battery > 50 ? '#22c55e' : r.battery > 25 ? '#f59e0b' : '#ef4444' })),
        },
        model: 'mock',
      }
    }

    // Default
    return {
      answer: `**Fleet Summary:** ${ctx.robots.length} robots, ${kpis.deliveriesToday} deliveries today, ${kpis.successRate}% success rate, avg delivery time ${kpis.avgDeliveryTime} min. Try asking about specific robots, delivery times, task distribution, or success rates.`,
      model: 'mock',
    }
  }

  // ── Parse Natural Language Task Command ──

  async parseTaskCommand(command: string): Promise<{
    type: 'medication' | 'lab_sample' | 'supplies' | 'equipment'
    priority: 'low' | 'medium' | 'high' | 'urgent'
    pickupLocation: string
    deliveryLocation: string
    specialInstructions: string
    confidence: number
  }> {
    const validLocations = [
      'Room 101', 'Room 102', 'Room 103', 'Room 104', 'Room 105',
      'Room 106', 'Room 107', 'Room 108', 'Room 109', 'Room 110',
      'Pharmacy', 'Laboratory', 'Nurse Station', 'Emergency Ward',
      'Operating Room', 'Radiology', 'Cafeteria', 'Supply Storage',
    ]

    if (this.isGeminiAvailable) {
      try {
        const prompt = `You are a hospital robot fleet task parser. Parse this natural language command into a structured task.

Valid locations: ${validLocations.join(', ')}

Command: "${command}"

Return ONLY a JSON object with these exact fields:
{
  "type": "medication" | "lab_sample" | "supplies" | "equipment",
  "priority": "low" | "medium" | "high" | "urgent",
  "pickupLocation": "<valid location>",
  "deliveryLocation": "<valid location>",
  "specialInstructions": "<any special notes from the command>",
  "confidence": <0.0 to 1.0>
}

Rules:
- If the command mentions "urgent", "emergency", "ASAP", "stat", set priority to "urgent"
- If it mentions "important" or "priority", set priority to "high"
- Medication tasks pick up from "Pharmacy" by default
- Lab sample tasks deliver to "Laboratory" by default
- Supply tasks pick up from "Supply Storage" by default
- Match room numbers like "Room 5" to "Room 105" (add 100 prefix)
- If a location can't be determined, use the most logical default
- Return ONLY the JSON, no other text`

        const result = await this.model!.generateContent(prompt)
        const text = result.response.text().trim()
        const jsonMatch = text.match(/\{[\s\S]*\}/)
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0])
          return {
            type: parsed.type || 'supplies',
            priority: parsed.priority || 'medium',
            pickupLocation: parsed.pickupLocation || 'Supply Storage',
            deliveryLocation: parsed.deliveryLocation || 'Room 101',
            specialInstructions: parsed.specialInstructions || '',
            confidence: Math.min(1, Math.max(0, parsed.confidence || 0.7)),
          }
        }
      } catch (err) {
        logger.error('Gemini parseTaskCommand failed, using fallback', { error: err })
      }
    }

    // Mock / fallback: regex-based extraction
    return this.parseTaskCommandFallback(command)
  }

  private parseTaskCommandFallback(command: string): {
    type: 'medication' | 'lab_sample' | 'supplies' | 'equipment'
    priority: 'low' | 'medium' | 'high' | 'urgent'
    pickupLocation: string
    deliveryLocation: string
    specialInstructions: string
    confidence: number
  } {
    const lower = command.toLowerCase()

    // Determine type
    let type: 'medication' | 'lab_sample' | 'supplies' | 'equipment' = 'supplies'
    if (/\b(med|medication|medicine|drug|pill|prescription|pharma)\b/.test(lower)) type = 'medication'
    else if (/\b(lab|sample|blood|test|specimen|urine)\b/.test(lower)) type = 'lab_sample'
    else if (/\b(equip|equipment|device|machine|monitor|x-ray|xray)\b/.test(lower)) type = 'equipment'
    else if (/\b(supply|supplies|linen|bed|bandage|gauze|glove)\b/.test(lower)) type = 'supplies'

    // Determine priority
    let priority: 'low' | 'medium' | 'high' | 'urgent' = 'medium'
    if (/\b(urgent|emergency|asap|stat|critical|immediate)\b/.test(lower)) priority = 'urgent'
    else if (/\b(important|high|priority|rush)\b/.test(lower)) priority = 'high'
    else if (/\b(low|whenever|no rush|not urgent)\b/.test(lower)) priority = 'low'

    // Extract room number
    let deliveryLocation = 'Room 101'
    const roomMatch = lower.match(/room\s*(\d+)/)
    if (roomMatch) {
      let num = parseInt(roomMatch[1], 10)
      if (num < 100) num += 100
      if (num >= 101 && num <= 110) deliveryLocation = `Room ${num}`
    } else if (/\b(pharmacy)\b/.test(lower)) {
      deliveryLocation = 'Pharmacy'
    } else if (/\b(lab|laboratory)\b/.test(lower)) {
      deliveryLocation = 'Laboratory'
    } else if (/\b(emergency|er|ward)\b/.test(lower)) {
      deliveryLocation = 'Emergency Ward'
    } else if (/\b(operating|surgery|or)\b/.test(lower)) {
      deliveryLocation = 'Operating Room'
    } else if (/\b(radiology|x-ray|xray|imaging)\b/.test(lower)) {
      deliveryLocation = 'Radiology'
    } else if (/\b(nurse|station)\b/.test(lower)) {
      deliveryLocation = 'Nurse Station'
    }

    // Default pickups by type
    let pickupLocation = 'Supply Storage'
    if (type === 'medication') pickupLocation = 'Pharmacy'
    else if (type === 'lab_sample') {
      pickupLocation = deliveryLocation
      deliveryLocation = 'Laboratory'
    }
    else if (type === 'equipment') pickupLocation = 'Radiology'

    // Ensure pickup != delivery
    if (pickupLocation === deliveryLocation) {
      if (type === 'medication') deliveryLocation = 'Room 101'
      else pickupLocation = 'Supply Storage'
    }

    return {
      type,
      priority,
      pickupLocation,
      deliveryLocation,
      specialInstructions: '',
      confidence: 0.75,
    }
  }

  // ── Parse Voice Command ──

  async parseVoiceCommand(transcript: string): Promise<{
    action: 'create_task' | 'stop_robot' | 'stop_all' | 'charge_robot' | 'resume_all' | 'fleet_status' | 'unknown'
    parameters: Record<string, string>
    confidence: number
    message: string
  }> {
    if (this.isGeminiAvailable) {
      try {
        const ctx = getFleetContext()
        const robotNames = ctx.robots.map(r => r.name).join(', ')

        const prompt = `You are a hospital robot fleet voice command parser.

Available robots: ${robotNames}

Voice transcript: "${transcript}"

Parse this into a command. Return ONLY a JSON object:
{
  "action": "create_task" | "stop_robot" | "stop_all" | "charge_robot" | "resume_all" | "fleet_status" | "unknown",
  "parameters": {
    "robotName": "<if applicable>",
    "taskType": "<medication|lab_sample|supplies|equipment if create_task>",
    "priority": "<low|medium|high|urgent if create_task>",
    "pickupLocation": "<if create_task>",
    "deliveryLocation": "<if create_task>"
  },
  "confidence": <0.0 to 1.0>,
  "message": "<brief human-readable description of what will happen>"
}

Rules:
- "stop all" / "halt" / "freeze" → stop_all
- "stop <robot name>" / "halt <robot name>" → stop_robot with robotName
- "charge <robot name>" / "send <robot name> to charge" → charge_robot
- "resume" / "start" / "go" → resume_all
- "status" / "how are" / "fleet" → fleet_status
- "send/deliver/bring <item> to <location>" → create_task
- Return ONLY the JSON`

        const result = await this.model!.generateContent(prompt)
        const text = result.response.text().trim()
        const jsonMatch = text.match(/\{[\s\S]*\}/)
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0])
          return {
            action: parsed.action || 'unknown',
            parameters: parsed.parameters || {},
            confidence: Math.min(1, Math.max(0, parsed.confidence || 0.5)),
            message: parsed.message || 'Command parsed',
          }
        }
      } catch (err) {
        logger.error('Gemini parseVoiceCommand failed, using fallback', { error: err })
      }
    }

    // Fallback: regex-based
    return this.parseVoiceCommandFallback(transcript)
  }

  // ── Generate Fleet Insights ──

  async generateInsights(): Promise<Array<{
    id: string
    type: 'trend' | 'alert' | 'tip' | 'goal'
    title: string
    description: string
    confidence: number
    category: 'Performance' | 'Efficiency' | 'Safety' | 'Optimization'
    recommendation: string
  }>> {
    const ctx = getFleetContext()
    const kpis = simulation.getKPIs()

    if (this.isGeminiAvailable) {
      try {
        const prompt = `You are an AI fleet analytics engine for hospital delivery robots. Analyze the fleet data and generate 4-6 actionable insights.

FLEET DATA:
${buildFleetSummaryText(ctx)}

KPIs: deliveries=${kpis.deliveriesToday}, avgTime=${kpis.avgDeliveryTime}min, successRate=${kpis.successRate}%, utilization=${kpis.fleetUtilization}%

Return ONLY a JSON array of insight objects:
[{
  "id": "insight-<number>",
  "type": "trend" | "alert" | "tip" | "goal",
  "title": "<short title>",
  "description": "<1-2 sentence description>",
  "confidence": <0.5 to 1.0>,
  "category": "Performance" | "Efficiency" | "Safety" | "Optimization",
  "recommendation": "<specific actionable recommendation>"
}]

Make insights data-driven using actual robot names and metrics. Return ONLY valid JSON array.`

        const result = await this.model!.generateContent(prompt)
        const text = result.response.text().trim()
        const jsonMatch = text.match(/\[[\s\S]*\]/)
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0])
          if (Array.isArray(parsed)) return parsed
        }
      } catch (err) {
        logger.error('Gemini generateInsights failed, using fallback', { error: err })
      }
    }

    return this.generateInsightsFallback(ctx, kpis)
  }

  private generateInsightsFallback(ctx: FleetContext, kpis: KPIData): Array<{
    id: string
    type: 'trend' | 'alert' | 'tip' | 'goal'
    title: string
    description: string
    confidence: number
    category: 'Performance' | 'Efficiency' | 'Safety' | 'Optimization'
    recommendation: string
  }> {
    const insights: Array<{
      id: string
      type: 'trend' | 'alert' | 'tip' | 'goal'
      title: string
      description: string
      confidence: number
      category: 'Performance' | 'Efficiency' | 'Safety' | 'Optimization'
      recommendation: string
    }> = []
    let counter = 1

    const bestRobot = [...ctx.robots].sort((a, b) => b.totalTasksCompleted - a.totalTasksCompleted)[0]
    const avgTasks = ctx.robots.reduce((s, r) => s + r.totalTasksCompleted, 0) / Math.max(ctx.robots.length, 1)
    if (bestRobot && bestRobot.totalTasksCompleted > avgTasks * 1.1) {
      insights.push({
        id: `insight-${counter++}`,
        type: 'trend',
        title: `${bestRobot.name} leads fleet performance`,
        description: `${bestRobot.name} has completed ${bestRobot.totalTasksCompleted} tasks, ${Math.round(((bestRobot.totalTasksCompleted - avgTasks) / Math.max(avgTasks, 1)) * 100)}% above fleet average. Success rate: ${bestRobot.successRate}%.`,
        confidence: 0.92,
        category: 'Performance',
        recommendation: `Study ${bestRobot.name}'s routing patterns to optimize other robots' performance.`,
      })
    }

    if (kpis.successRate < 95) {
      insights.push({
        id: `insight-${counter++}`,
        type: 'alert',
        title: 'Success rate below target',
        description: `Current success rate is ${kpis.successRate}%, below the 95% operational target. ${ctx.failedTasks.length} tasks have failed.`,
        confidence: 0.88,
        category: 'Performance',
        recommendation: 'Investigate failed task routes for recurring obstacles and update navigation maps.',
      })
    }

    if (ctx.lowBatteryRobots.length > 0) {
      insights.push({
        id: `insight-${counter++}`,
        type: 'alert',
        title: `${ctx.lowBatteryRobots.length} robot(s) with low battery`,
        description: `${ctx.lowBatteryRobots.map(r => r.name).join(', ')} ${ctx.lowBatteryRobots.length === 1 ? 'has' : 'have'} battery below 30%. Risk of task interruption.`,
        confidence: 0.95,
        category: 'Safety',
        recommendation: 'Implement staggered charging schedule to maintain at least 80% fleet availability.',
      })
    }

    if (ctx.idleRobots.length > 0 && ctx.pendingTasks.length > 0) {
      insights.push({
        id: `insight-${counter++}`,
        type: 'tip',
        title: 'Idle capacity available for pending tasks',
        description: `${ctx.idleRobots.length} robot(s) idle while ${ctx.pendingTasks.length} task(s) await assignment. Potential throughput gain of ${Math.min(ctx.idleRobots.length, ctx.pendingTasks.length)} tasks.`,
        confidence: 0.9,
        category: 'Efficiency',
        recommendation: `Deploy ${ctx.idleRobots.map(r => r.name).join(', ')} to clear the pending queue.`,
      })
    }

    insights.push({
      id: `insight-${counter++}`,
      type: 'goal',
      title: 'Battery optimization opportunity',
      description: `Fleet average battery is ${ctx.avgBattery}%. Optimizing charging windows could reduce downtime by an estimated 20%.`,
      confidence: 0.78,
      category: 'Optimization',
      recommendation: 'Schedule charging during low-demand periods (early morning, late evening) to maximize availability.',
    })

    if (ctx.maintenanceDueRobots.length > 0) {
      insights.push({
        id: `insight-${counter++}`,
        type: 'alert',
        title: 'Deferred maintenance detected',
        description: `${ctx.maintenanceDueRobots.map(r => r.name).join(', ')} ${ctx.maintenanceDueRobots.length === 1 ? 'has' : 'have'} pending maintenance. Deferred maintenance increases failure probability.`,
        confidence: 0.85,
        category: 'Safety',
        recommendation: 'Complete maintenance during next shift change to prevent unplanned downtime.',
      })
    }

    return insights
  }

  // ── Task Prioritization ──

  private lastPrioritizationResult: Array<{
    taskId: string
    rank: number
    score: number
    reasoning: string
  }> = []

  async prioritizeTasks(
    tasks: Array<{
      id: string
      type: string
      priority: string
      pickupLocation: string
      deliveryLocation: string
      createdAt: string
    }>
  ): Promise<Array<{ taskId: string; rank: number; score: number; reasoning: string }>> {
    if (tasks.length === 0) return []

    if (this.isGeminiAvailable) {
      try {
        const prompt = `You are a hospital task prioritization engine. Rank these tasks by urgency.

TASKS:
${tasks.map((t, i) => `${i + 1}. ID=${t.id}, type=${t.type}, priority=${t.priority}, from="${t.pickupLocation}", to="${t.deliveryLocation}", created="${t.createdAt}"`).join('\n')}

CONTEXT:
- This is a hospital environment. Patient safety is paramount.
- Medication and lab sample deliveries to critical areas (ICU, Emergency Ward, Operating Room) are highest priority.
- Task priority levels: urgent > high > medium > low
- Older tasks should generally be processed before newer ones at the same priority.

Return ONLY a JSON array sorted by urgency (most urgent first):
[{ "taskId": "<id>", "rank": <1-based>, "score": <0-100>, "reasoning": "<1 sentence why>" }]

Return ONLY the JSON array.`

        const result = await this.model!.generateContent(prompt)
        const text = result.response.text().trim()
        const jsonMatch = text.match(/\[[\s\S]*\]/)
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0])
          if (Array.isArray(parsed)) {
            const ranked = parsed.map((item: { taskId: string; rank: number; score: number; reasoning: string }, idx: number) => ({
              taskId: String(item.taskId),
              rank: idx + 1,
              score: Math.min(100, Math.max(0, Number(item.score) || 0)),
              reasoning: String(item.reasoning || 'Ranked by AI analysis'),
            }))
            this.lastPrioritizationResult = ranked
            return ranked
          }
        }
      } catch (err) {
        logger.error('Gemini prioritizeTasks failed, using fallback', { error: err })
      }
    }

    // Rule-based fallback
    return this.prioritizeTasksFallback(tasks)
  }

  private prioritizeTasksFallback(
    tasks: Array<{
      id: string
      type: string
      priority: string
      pickupLocation: string
      deliveryLocation: string
      createdAt: string
    }>
  ): Array<{ taskId: string; rank: number; score: number; reasoning: string }> {
    const TYPE_SCORES: Record<string, number> = {
      medication: 70,
      lab_sample: 60,
      equipment: 50,
      supplies: 40,
      food: 30,
      linen: 20,
      waste: 10,
    }

    const PRIORITY_SCORES: Record<string, number> = {
      urgent: 30,
      high: 20,
      medium: 10,
      low: 0,
    }

    const CRITICAL_DESTINATIONS = ['icu', 'emergency ward', 'operating room', 'emergency', 'surgery suite']

    const scored = tasks.map((t) => {
      let score = TYPE_SCORES[t.type] ?? 35
      score += PRIORITY_SCORES[t.priority] ?? 5

      // ICU/Emergency destination boost
      const destLower = t.deliveryLocation.toLowerCase()
      if (CRITICAL_DESTINATIONS.some((d) => destLower.includes(d))) {
        score += 15
      }

      // Older tasks get a slight boost (up to 5 points for tasks > 5 min old)
      const ageMs = Date.now() - new Date(t.createdAt).getTime()
      const ageMinutes = ageMs / 60_000
      score += Math.min(5, Math.round(ageMinutes * 0.5))

      score = Math.min(100, Math.max(0, score))

      const reasons: string[] = []
      if (t.priority === 'urgent') reasons.push('urgent priority')
      else if (t.priority === 'high') reasons.push('high priority')
      if (TYPE_SCORES[t.type] && TYPE_SCORES[t.type] >= 60) reasons.push(`${t.type} is critical delivery type`)
      if (CRITICAL_DESTINATIONS.some((d) => destLower.includes(d))) reasons.push(`destination ${t.deliveryLocation} is a critical area`)
      if (ageMinutes > 3) reasons.push(`task is ${Math.round(ageMinutes)} min old`)
      if (reasons.length === 0) reasons.push('standard prioritization')

      return {
        taskId: t.id,
        score,
        reasoning: reasons.join('; '),
      }
    })

    scored.sort((a, b) => b.score - a.score)

    const ranked = scored.map((item, idx) => ({
      ...item,
      rank: idx + 1,
    }))

    this.lastPrioritizationResult = ranked
    return ranked
  }

  getPrioritizationReasoning(): Array<{ taskId: string; rank: number; score: number; reasoning: string }> {
    return [...this.lastPrioritizationResult]
  }

  private parseVoiceCommandFallback(transcript: string): {
    action: 'create_task' | 'stop_robot' | 'stop_all' | 'charge_robot' | 'resume_all' | 'fleet_status' | 'unknown'
    parameters: Record<string, string>
    confidence: number
    message: string
  } {
    const lower = transcript.toLowerCase()
    const ctx = getFleetContext()

    // Stop all
    if (/\b(stop all|halt all|freeze|emergency stop|stop everything)\b/.test(lower)) {
      return { action: 'stop_all', parameters: {}, confidence: 0.9, message: 'Stopping all robots' }
    }

    // Resume all
    if (/\b(resume all|start all|resume operations|go|continue)\b/.test(lower)) {
      return { action: 'resume_all', parameters: {}, confidence: 0.85, message: 'Resuming all robots' }
    }

    // Fleet status
    if (/\b(status|fleet status|how are|overview|report)\b/.test(lower)) {
      return { action: 'fleet_status', parameters: {}, confidence: 0.85, message: 'Getting fleet status' }
    }

    // Stop specific robot
    for (const robot of ctx.robots) {
      if (lower.includes(`stop ${robot.name.toLowerCase()}`) || lower.includes(`halt ${robot.name.toLowerCase()}`)) {
        return {
          action: 'stop_robot',
          parameters: { robotName: robot.name, robotId: robot.id },
          confidence: 0.9,
          message: `Stopping ${robot.name}`,
        }
      }
    }

    // Charge specific robot
    for (const robot of ctx.robots) {
      if (lower.includes(`charge ${robot.name.toLowerCase()}`) || lower.includes(`send ${robot.name.toLowerCase()} to charg`)) {
        return {
          action: 'charge_robot',
          parameters: { robotName: robot.name, robotId: robot.id },
          confidence: 0.85,
          message: `Sending ${robot.name} to charge`,
        }
      }
    }

    // Create task
    if (/\b(send|deliver|bring|take|transport|pickup|pick up)\b/.test(lower)) {
      const parsed = this.parseTaskCommandFallback(transcript)
      return {
        action: 'create_task',
        parameters: {
          taskType: parsed.type,
          priority: parsed.priority,
          pickupLocation: parsed.pickupLocation,
          deliveryLocation: parsed.deliveryLocation,
        },
        confidence: 0.7,
        message: `Creating ${parsed.priority} ${parsed.type} task: ${parsed.pickupLocation} → ${parsed.deliveryLocation}`,
      }
    }

    return { action: 'unknown', parameters: {}, confidence: 0.3, message: 'Could not understand command. Try "send medication to Room 5" or "stop Atlas".' }
  }
}

// Export singleton
export const geminiAI = new GeminiAIService()
