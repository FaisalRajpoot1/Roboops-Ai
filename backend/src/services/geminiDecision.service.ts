import { GoogleGenerativeAI, GenerativeModel } from '@google/generative-ai'
import { v4 as uuidv4 } from 'uuid'
import { environment } from '../config/environment'
import { logger } from '../config/logger'
import type { Robot } from '../types/robot.types'
import type { Task } from '../types/task.types'
import type { Alert } from '../types/api.types'
import { getDistance, getLocationPosition } from './hospital.data'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface AIDecision {
  id: string
  timestamp: string
  type: 'task_assignment' | 'fleet_optimization' | 'failure_recovery' | 'charging_recommendation'
  input: {
    taskId?: string
    taskType?: string
    taskPriority?: string
    availableRobots: string[] // robot names
    fleetState: string // brief summary
  }
  decision: {
    action: string // e.g., "Assign task to Atlas"
    selectedRobotId?: string
    selectedRobotName?: string
    reasoning: string // Gemini's explanation
    confidence: number // 0-1
    alternativeAction?: string
    riskFactors?: string[]
  }
  outcome?: {
    success: boolean
    actualTime?: number
    notes?: string
  }
  model: 'gemini' | 'fallback'
}

interface GeminiTaskAssignmentResponse {
  selectedRobotId: string
  reasoning: string
  confidence: number
  alternativeRobotId: string | null
  riskFactors: string[]
  estimatedCompletionTime: number
}

export interface FleetRecommendation {
  id: string
  timestamp: string
  recommendations: Array<{
    type: 'charge' | 'redistribute' | 'maintenance' | 'optimize' | 'alert'
    robotId?: string
    robotName?: string
    action: string
    reasoning: string
    priority: 'low' | 'medium' | 'high' | 'urgent'
  }>
  fleetSummary: string
  model: 'gemini' | 'fallback'
}

export interface DecisionStats {
  totalDecisions: number
  geminiDecisions: number
  fallbackDecisions: number
  averageConfidence: number
  decisionsByType: Record<string, number>
  successRate: number
  recentDecisions: number // last 5 minutes
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const GEMINI_TIMEOUT_MS = 4000
const MAX_DECISION_LOG_SIZE = 500
const RECENT_WINDOW_MS = 5 * 60 * 1000 // 5 minutes

// ---------------------------------------------------------------------------
// GeminiDecisionService
// ---------------------------------------------------------------------------

class GeminiDecisionService {
  private genAI: GoogleGenerativeAI | null = null
  private model: GenerativeModel | null = null
  private decisionLog: AIDecision[] = []

  constructor() {
    const apiKey = environment.geminiApiKey
    if (apiKey && apiKey.trim().length > 0) {
      try {
        this.genAI = new GoogleGenerativeAI(apiKey)
        this.model = this.genAI.getGenerativeModel({ model: 'gemini-2.0-flash' })
        logger.info('GeminiDecisionService initialized with API key')
      } catch (err) {
        logger.error('Failed to initialize GeminiDecisionService', { error: err })
        this.genAI = null
        this.model = null
      }
    } else {
      logger.warn('No Gemini API key found — GeminiDecisionService will use fallback scoring')
    }
  }

  // -----------------------------------------------------------------------
  // Public: decide which robot should receive a task
  // -----------------------------------------------------------------------

  async decideTaskAssignment(
    task: Task,
    availableRobots: Robot[],
    allRobots: Robot[],
    recentDecisions: AIDecision[] = []
  ): Promise<{ robotId: string; decision: AIDecision } | null> {
    if (availableRobots.length === 0) return null

    const fleetSummary = this.buildFleetSummary(allRobots)

    // If Gemini is available, try AI-powered decision with timeout
    if (this.isAvailable) {
      try {
        const result = await this.callGeminiForTaskAssignment(
          task,
          availableRobots,
          allRobots,
          recentDecisions,
          fleetSummary
        )

        if (result) {
          // Verify the selected robot is actually available
          const selectedRobot = availableRobots.find(r => r.id === result.selectedRobotId)
          if (selectedRobot) {
            const decision = this.createDecision(
              'task_assignment',
              {
                taskId: task.id,
                taskType: task.type,
                taskPriority: task.priority,
                availableRobots: availableRobots.map(r => r.name),
                fleetState: fleetSummary,
              },
              {
                action: `Assign task to ${selectedRobot.name}`,
                selectedRobotId: selectedRobot.id,
                selectedRobotName: selectedRobot.name,
                reasoning: result.reasoning,
                confidence: result.confidence,
                alternativeAction: result.alternativeRobotId
                  ? `Alternative: assign to ${availableRobots.find(r => r.id === result.alternativeRobotId)?.name || result.alternativeRobotId}`
                  : undefined,
                riskFactors: result.riskFactors,
              },
              'gemini'
            )

            this.storeDecision(decision)
            return { robotId: selectedRobot.id, decision }
          }

          logger.warn('Gemini selected unavailable robot, falling back to scoring', {
            selectedId: result.selectedRobotId,
            availableIds: availableRobots.map(r => r.id),
          })
        }
      } catch (err) {
        logger.error('Gemini task assignment failed, using fallback', { error: err })
      }
    }

    // Fallback: use the existing scoring algorithm
    return this.fallbackTaskAssignment(task, availableRobots, fleetSummary)
  }

  // -----------------------------------------------------------------------
  // Public: fleet-level decision-making
  // -----------------------------------------------------------------------

  async decideFleetAction(
    robots: Robot[],
    tasks: Task[],
    alerts: Alert[]
  ): Promise<FleetRecommendation> {
    const fleetSummary = this.buildFleetSummary(robots)
    const timestamp = new Date().toISOString()
    const id = `fleet-rec-${uuidv4().slice(0, 8)}`

    if (this.isAvailable) {
      try {
        const result = await this.callGeminiForFleetAction(robots, tasks, alerts, fleetSummary)

        if (result) {
          // Store a decision log entry for fleet optimization
          const decision = this.createDecision(
            'fleet_optimization',
            {
              availableRobots: robots.map(r => r.name),
              fleetState: fleetSummary,
            },
            {
              action: `Fleet optimization: ${result.recommendations.length} recommendation(s)`,
              reasoning: result.recommendations.map(r => r.action).join('; '),
              confidence: 0.8,
              riskFactors: result.recommendations
                .filter(r => r.priority === 'high' || r.priority === 'urgent')
                .map(r => r.action),
            },
            'gemini'
          )
          this.storeDecision(decision)

          return {
            id,
            timestamp,
            recommendations: result.recommendations,
            fleetSummary,
            model: 'gemini',
          }
        }
      } catch (err) {
        logger.error('Gemini fleet action failed, using fallback', { error: err })
      }
    }

    // Fallback: rule-based fleet recommendations
    return this.fallbackFleetAction(id, timestamp, robots, tasks, fleetSummary)
  }

  // -----------------------------------------------------------------------
  // Public: get decision log
  // -----------------------------------------------------------------------

  getDecisionLog(limit?: number): AIDecision[] {
    const effectiveLimit = limit && limit > 0 ? limit : 50
    return this.decisionLog.slice(-effectiveLimit).reverse()
  }

  // -----------------------------------------------------------------------
  // Public: get decision stats
  // -----------------------------------------------------------------------

  getDecisionStats(): DecisionStats {
    const total = this.decisionLog.length
    const geminiCount = this.decisionLog.filter(d => d.model === 'gemini').length
    const fallbackCount = this.decisionLog.filter(d => d.model === 'fallback').length

    const withOutcome = this.decisionLog.filter(d => d.outcome !== undefined)
    const successCount = withOutcome.filter(d => d.outcome?.success).length
    const successRate = withOutcome.length > 0
      ? Math.round((successCount / withOutcome.length) * 100) / 100
      : 0

    const confidences = this.decisionLog.map(d => d.decision.confidence)
    const avgConfidence = confidences.length > 0
      ? Math.round((confidences.reduce((a, b) => a + b, 0) / confidences.length) * 100) / 100
      : 0

    const decisionsByType: Record<string, number> = {}
    for (const d of this.decisionLog) {
      decisionsByType[d.type] = (decisionsByType[d.type] || 0) + 1
    }

    const recentCutoff = Date.now() - RECENT_WINDOW_MS
    const recentCount = this.decisionLog.filter(
      d => new Date(d.timestamp).getTime() > recentCutoff
    ).length

    return {
      totalDecisions: total,
      geminiDecisions: geminiCount,
      fallbackDecisions: fallbackCount,
      averageConfidence: avgConfidence,
      decisionsByType,
      successRate,
      recentDecisions: recentCount,
    }
  }

  // -----------------------------------------------------------------------
  // Public: record outcome for a previous decision
  // -----------------------------------------------------------------------

  recordOutcome(
    taskId: string,
    success: boolean,
    actualTime?: number,
    notes?: string
  ): void {
    // Find the most recent decision for this task
    for (let i = this.decisionLog.length - 1; i >= 0; i--) {
      const d = this.decisionLog[i]
      if (d.input.taskId === taskId && !d.outcome) {
        d.outcome = { success, actualTime, notes }
        logger.debug('Recorded decision outcome', { decisionId: d.id, taskId, success })
        return
      }
    }
  }

  // -----------------------------------------------------------------------
  // Public: get recent decisions (for context in future calls)
  // -----------------------------------------------------------------------

  getRecentDecisions(limit = 5): AIDecision[] {
    return this.decisionLog.slice(-limit)
  }

  // -----------------------------------------------------------------------
  // Private: availability check
  // -----------------------------------------------------------------------

  private get isAvailable(): boolean {
    return this.model !== null
  }

  // -----------------------------------------------------------------------
  // Private: Gemini API call for task assignment (with timeout)
  // -----------------------------------------------------------------------

  private async callGeminiForTaskAssignment(
    task: Task,
    availableRobots: Robot[],
    allRobots: Robot[],
    recentDecisions: AIDecision[],
    fleetSummary: string
  ): Promise<GeminiTaskAssignmentResponse | null> {
    const prompt = this.buildTaskAssignmentPrompt(task, availableRobots, allRobots, recentDecisions, fleetSummary)

    const result = await Promise.race([
      this.model!.generateContent(prompt),
      new Promise<null>((_, reject) =>
        setTimeout(() => reject(new Error('Gemini timeout exceeded')), GEMINI_TIMEOUT_MS)
      ),
    ])

    if (!result) return null

    const text = (result as any).response.text().trim()
    return this.parseTaskAssignmentResponse(text, availableRobots)
  }

  // -----------------------------------------------------------------------
  // Private: Gemini API call for fleet action (with timeout)
  // -----------------------------------------------------------------------

  private async callGeminiForFleetAction(
    robots: Robot[],
    tasks: Task[],
    alerts: Alert[],
    fleetSummary: string
  ): Promise<FleetRecommendation | null> {
    const prompt = this.buildFleetActionPrompt(robots, tasks, alerts, fleetSummary)

    const result = await Promise.race([
      this.model!.generateContent(prompt),
      new Promise<null>((_, reject) =>
        setTimeout(() => reject(new Error('Gemini fleet timeout exceeded')), GEMINI_TIMEOUT_MS + 2000)
      ),
    ])

    if (!result) return null

    const text = (result as any).response.text().trim()
    return this.parseFleetActionResponse(text, robots)
  }

  // -----------------------------------------------------------------------
  // Private: build prompts
  // -----------------------------------------------------------------------

  private buildTaskAssignmentPrompt(
    task: Task,
    availableRobots: Robot[],
    allRobots: Robot[],
    recentDecisions: AIDecision[],
    fleetSummary: string
  ): string {
    const robotDetails = availableRobots.map(r => {
      const pickupPos = getLocationPosition(task.pickupLocation)
      const distance = getDistance(r.position, pickupPos)
      return `  - ${r.name} (${r.id}): battery=${r.battery}%, location="${r.location}", speed=${r.speed}m/s, successRate=${r.successRate}%, tasksCompleted=${r.totalTasksCompleted}, distanceToPickup=${Math.round(distance * 10) / 10} units, maintenanceRequired=${r.maintenanceRequired}`
    }).join('\n')

    const recentDecisionSummary = recentDecisions.length > 0
      ? recentDecisions.slice(-3).map(d =>
          `  - ${d.decision.action} (confidence: ${d.decision.confidence}, model: ${d.model})`
        ).join('\n')
      : '  None'

    return `You are a hospital robot fleet manager AI. Your job is to assign delivery tasks to the best available robot.

TASK TO ASSIGN:
- ID: ${task.id}
- Type: ${task.type}
- Priority: ${task.priority}
- Pickup: "${task.pickupLocation}"
- Delivery: "${task.deliveryLocation}"
- Special Instructions: "${task.specialInstructions || 'None'}"

AVAILABLE ROBOTS (idle with battery > 20%):
${robotDetails}

FLEET OVERVIEW:
${fleetSummary}

RECENT DECISIONS:
${recentDecisionSummary}

DECISION CRITERIA:
1. Proximity to pickup location (closer is better, saves time and battery)
2. Battery level (higher is better, ensures task completion)
3. Success rate (higher is better, more reliable)
4. Current workload distribution (spread tasks evenly)
5. Task priority (urgent/high tasks need the most reliable robot)
6. Maintenance status (avoid robots needing maintenance for critical tasks)

Return ONLY a JSON object with this exact structure, no other text:
{
  "selectedRobotId": "<robot id>",
  "reasoning": "<1-2 sentences explaining why this robot was selected>",
  "confidence": <0.0 to 1.0>,
  "alternativeRobotId": "<backup robot id or null>",
  "riskFactors": ["<risk 1>", "<risk 2>"],
  "estimatedCompletionTime": <seconds>
}`
  }

  private buildFleetActionPrompt(
    robots: Robot[],
    tasks: Task[],
    alerts: Alert[],
    fleetSummary: string
  ): string {
    const pendingTasks = tasks.filter(t => t.status === 'pending')
    const inProgressTasks = tasks.filter(t => t.status === 'in_progress')
    const failedTasks = tasks.filter(t => t.status === 'failed').slice(0, 5)
    const recentAlerts = alerts.filter(a => !a.acknowledged).slice(0, 5)

    const taskSummary = `Pending: ${pendingTasks.length}, In Progress: ${inProgressTasks.length}, Failed (recent): ${failedTasks.length}`

    const alertSummary = recentAlerts.length > 0
      ? recentAlerts.map(a => `  - [${a.severity}] ${a.message}`).join('\n')
      : '  No unacknowledged alerts'

    return `You are a hospital robot fleet optimization AI. Analyze the current fleet state and recommend proactive actions.

FLEET STATUS:
${fleetSummary}

TASK SUMMARY: ${taskSummary}

UNACKNOWLEDGED ALERTS:
${alertSummary}

Analyze the fleet and provide recommendations. Consider:
1. Robots that should be sent to charge (battery < 30% and idle, or < 20%)
2. Task redistribution opportunities
3. Maintenance flags for robots with declining performance
4. Risk factors (robots with low battery doing critical tasks)
5. Optimization opportunities (idle robots when tasks are pending)

Return ONLY a JSON object with this exact structure, no other text:
{
  "recommendations": [
    {
      "type": "charge|redistribute|maintenance|optimize|alert",
      "robotId": "<robot id or null>",
      "robotName": "<robot name or null>",
      "action": "<specific action to take>",
      "reasoning": "<brief explanation>",
      "priority": "low|medium|high|urgent"
    }
  ]
}`
  }

  // -----------------------------------------------------------------------
  // Private: parse Gemini responses
  // -----------------------------------------------------------------------

  private parseTaskAssignmentResponse(
    text: string,
    availableRobots: Robot[]
  ): GeminiTaskAssignmentResponse | null {
    try {
      // Extract JSON from response (handle markdown code blocks)
      const jsonMatch = text.match(/\{[\s\S]*\}/)
      if (!jsonMatch) {
        logger.warn('No JSON found in Gemini task assignment response')
        return null
      }

      const parsed = JSON.parse(jsonMatch[0]) as GeminiTaskAssignmentResponse

      // Validate required fields
      if (!parsed.selectedRobotId || typeof parsed.reasoning !== 'string') {
        logger.warn('Invalid Gemini task assignment response structure')
        return null
      }

      // Validate robot exists in available list
      if (!availableRobots.find(r => r.id === parsed.selectedRobotId)) {
        logger.warn('Gemini selected an unavailable robot', { selectedId: parsed.selectedRobotId })
        return null
      }

      // Clamp confidence to valid range
      parsed.confidence = Math.max(0, Math.min(1, parsed.confidence || 0.5))

      // Ensure risk factors is an array
      if (!Array.isArray(parsed.riskFactors)) {
        parsed.riskFactors = []
      }

      return parsed
    } catch (err) {
      logger.error('Failed to parse Gemini task assignment response', { error: err, text })
      return null
    }
  }

  private parseFleetActionResponse(
    text: string,
    robots: Robot[]
  ): FleetRecommendation | null {
    try {
      const jsonMatch = text.match(/\{[\s\S]*\}/)
      if (!jsonMatch) {
        logger.warn('No JSON found in Gemini fleet action response')
        return null
      }

      const parsed = JSON.parse(jsonMatch[0])

      if (!Array.isArray(parsed.recommendations)) {
        logger.warn('Invalid Gemini fleet action response structure')
        return null
      }

      // Validate and sanitize each recommendation
      const validTypes = ['charge', 'redistribute', 'maintenance', 'optimize', 'alert']
      const validPriorities = ['low', 'medium', 'high', 'urgent']

      const recommendations = parsed.recommendations
        .filter((r: any) => r && typeof r.action === 'string')
        .map((r: any) => ({
          type: validTypes.includes(r.type) ? r.type : 'optimize',
          robotId: r.robotId && robots.find(rb => rb.id === r.robotId) ? r.robotId : undefined,
          robotName: r.robotName || undefined,
          action: String(r.action),
          reasoning: String(r.reasoning || ''),
          priority: validPriorities.includes(r.priority) ? r.priority : 'medium',
        }))
        .slice(0, 10) // Cap at 10 recommendations

      return {
        id: '',
        timestamp: '',
        recommendations,
        fleetSummary: '',
        model: 'gemini',
      }
    } catch (err) {
      logger.error('Failed to parse Gemini fleet action response', { error: err, text })
      return null
    }
  }

  // -----------------------------------------------------------------------
  // Private: fallback scoring algorithm (mirrors original findBestRobot)
  // -----------------------------------------------------------------------

  private fallbackTaskAssignment(
    task: Task,
    availableRobots: Robot[],
    fleetSummary: string
  ): { robotId: string; decision: AIDecision } | null {
    const pickupPos = getLocationPosition(task.pickupLocation)
    let bestRobot: Robot | null = null
    let bestScore = -Infinity
    let bestReasonParts: string[] = []

    for (const robot of availableRobots) {
      const distance = getDistance(robot.position, pickupPos)
      const distanceScore = distance > 0 ? (1 / distance) * 40 : 40
      const batteryScore = (robot.battery / 100) * 30
      const successScore = (robot.successRate / 100) * 30
      const score = distanceScore + batteryScore + successScore

      if (score > bestScore) {
        bestScore = score
        bestRobot = robot
        bestReasonParts = [
          `distance score: ${Math.round(distanceScore * 10) / 10}`,
          `battery score: ${Math.round(batteryScore * 10) / 10}`,
          `success score: ${Math.round(successScore * 10) / 10}`,
          `total: ${Math.round(score * 10) / 10}`,
        ]
      }
    }

    if (!bestRobot) return null

    // Find alternative
    let altRobot: Robot | null = null
    let altScore = -Infinity
    for (const robot of availableRobots) {
      if (robot.id === bestRobot.id) continue
      const distance = getDistance(robot.position, pickupPos)
      const distanceScore = distance > 0 ? (1 / distance) * 40 : 40
      const batteryScore = (robot.battery / 100) * 30
      const successScore = (robot.successRate / 100) * 30
      const score = distanceScore + batteryScore + successScore
      if (score > altScore) {
        altScore = score
        altRobot = robot
      }
    }

    const confidence = Math.min(
      0.95,
      0.5 + (bestScore / 100) * 0.3 + (availableRobots.length > 1 ? 0.1 : 0)
    )

    const riskFactors: string[] = []
    if (bestRobot.battery < 40) riskFactors.push(`Low battery (${bestRobot.battery}%)`)
    if (bestRobot.maintenanceRequired) riskFactors.push('Maintenance required')
    if (bestRobot.successRate < 90) riskFactors.push(`Below-average success rate (${bestRobot.successRate}%)`)

    const decision = this.createDecision(
      'task_assignment',
      {
        taskId: task.id,
        taskType: task.type,
        taskPriority: task.priority,
        availableRobots: availableRobots.map(r => r.name),
        fleetState: fleetSummary,
      },
      {
        action: `Assign task to ${bestRobot.name}`,
        selectedRobotId: bestRobot.id,
        selectedRobotName: bestRobot.name,
        reasoning: `Selected by scoring algorithm (proximity 40%, battery 30%, performance 30%). ${bestRobot.name} scored highest: ${bestReasonParts.join(', ')}.`,
        confidence: Math.round(confidence * 100) / 100,
        alternativeAction: altRobot ? `Alternative: assign to ${altRobot.name}` : undefined,
        riskFactors,
      },
      'fallback'
    )

    this.storeDecision(decision)
    return { robotId: bestRobot.id, decision }
  }

  // -----------------------------------------------------------------------
  // Private: fallback fleet recommendations (rule-based)
  // -----------------------------------------------------------------------

  private fallbackFleetAction(
    id: string,
    timestamp: string,
    robots: Robot[],
    tasks: Task[],
    fleetSummary: string
  ): FleetRecommendation {
    const recommendations: FleetRecommendation['recommendations'] = []

    // Check for robots that should charge
    for (const robot of robots) {
      if (robot.status === 'idle' && robot.battery < 30) {
        recommendations.push({
          type: 'charge',
          robotId: robot.id,
          robotName: robot.name,
          action: `Send ${robot.name} to charging station`,
          reasoning: `Battery at ${robot.battery}% while idle — charge proactively to prevent task interruption.`,
          priority: robot.battery < 20 ? 'high' : 'medium',
        })
      }

      if (robot.status === 'active' && robot.battery < 25) {
        recommendations.push({
          type: 'alert',
          robotId: robot.id,
          robotName: robot.name,
          action: `Monitor ${robot.name} battery closely`,
          reasoning: `Battery at ${robot.battery}% while actively delivering. May need to abort task if battery drops further.`,
          priority: 'urgent',
        })
      }
    }

    // Check for maintenance
    for (const robot of robots) {
      if (robot.maintenanceRequired && robot.status === 'idle') {
        recommendations.push({
          type: 'maintenance',
          robotId: robot.id,
          robotName: robot.name,
          action: `Schedule maintenance for ${robot.name}`,
          reasoning: `Maintenance flagged. Current success rate: ${robot.successRate}%. Completing maintenance now will prevent future task failures.`,
          priority: robot.successRate < 90 ? 'high' : 'medium',
        })
      }
    }

    // Check for idle robots with pending tasks
    const pendingTasks = tasks.filter(t => t.status === 'pending')
    const idleRobots = robots.filter(r => r.status === 'idle' && r.battery > 20)
    if (pendingTasks.length > 0 && idleRobots.length > 0) {
      recommendations.push({
        type: 'redistribute',
        action: `Deploy ${Math.min(idleRobots.length, pendingTasks.length)} idle robot(s) to handle ${pendingTasks.length} pending task(s)`,
        reasoning: `${idleRobots.map(r => r.name).join(', ')} available to handle pending queue. Assign tasks to reduce wait times.`,
        priority: pendingTasks.some(t => t.priority === 'urgent') ? 'high' : 'medium',
      })
    }

    // Check for robots with low success rates
    for (const robot of robots) {
      if (robot.successRate < 85 && robot.totalTasksCompleted > 5) {
        recommendations.push({
          type: 'alert',
          robotId: robot.id,
          robotName: robot.name,
          action: `Investigate ${robot.name} declining performance`,
          reasoning: `Success rate at ${robot.successRate}% over ${robot.totalTasksCompleted} tasks. Consider diagnostics or reduced workload.`,
          priority: 'medium',
        })
      }
    }

    // Store fleet optimization decision
    if (recommendations.length > 0) {
      const decision = this.createDecision(
        'fleet_optimization',
        {
          availableRobots: robots.map(r => r.name),
          fleetState: fleetSummary,
        },
        {
          action: `Fleet optimization: ${recommendations.length} recommendation(s)`,
          reasoning: recommendations.map(r => r.action).join('; '),
          confidence: 0.7,
          riskFactors: recommendations
            .filter(r => r.priority === 'high' || r.priority === 'urgent')
            .map(r => r.action),
        },
        'fallback'
      )
      this.storeDecision(decision)
    }

    return {
      id,
      timestamp,
      recommendations,
      fleetSummary,
      model: 'fallback',
    }
  }

  // -----------------------------------------------------------------------
  // Private: helpers
  // -----------------------------------------------------------------------

  private buildFleetSummary(robots: Robot[]): string {
    const active = robots.filter(r => r.status === 'active').length
    const idle = robots.filter(r => r.status === 'idle').length
    const charging = robots.filter(r => r.status === 'charging').length
    const error = robots.filter(r => r.status === 'error').length
    const offline = robots.filter(r => r.status === 'offline').length
    const avgBattery = robots.length > 0
      ? Math.round(robots.reduce((s, r) => s + r.battery, 0) / robots.length)
      : 0
    const avgSuccess = robots.length > 0
      ? Math.round((robots.reduce((s, r) => s + r.successRate, 0) / robots.length) * 10) / 10
      : 0

    return `${robots.length} robots: ${active} active, ${idle} idle, ${charging} charging, ${error} error, ${offline} offline | Avg battery: ${avgBattery}% | Avg success: ${avgSuccess}%`
  }

  private createDecision(
    type: AIDecision['type'],
    input: AIDecision['input'],
    decision: AIDecision['decision'],
    model: AIDecision['model']
  ): AIDecision {
    return {
      id: `decision-${uuidv4().slice(0, 8)}`,
      timestamp: new Date().toISOString(),
      type,
      input,
      decision,
      model,
    }
  }

  private storeDecision(decision: AIDecision): void {
    this.decisionLog.push(decision)

    // Trim log if it exceeds max size
    if (this.decisionLog.length > MAX_DECISION_LOG_SIZE) {
      this.decisionLog = this.decisionLog.slice(-MAX_DECISION_LOG_SIZE)
    }

    logger.debug('AI decision stored', {
      id: decision.id,
      type: decision.type,
      model: decision.model,
      action: decision.decision.action,
    })
  }
}

// ---------------------------------------------------------------------------
// Export singleton
// ---------------------------------------------------------------------------

export const geminiDecision = new GeminiDecisionService()
