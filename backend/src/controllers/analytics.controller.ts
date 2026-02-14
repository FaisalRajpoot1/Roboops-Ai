import { Request, Response } from 'express'
import { simulation } from '../services/simulation.service'
import { analyticsService } from '../services/analytics.service'
import { geminiAI } from '../services/geminiAI.service'
import { successResponse, errorResponse } from '../utils/responses'
import { logger } from '../config/logger'

/**
 * GET /dashboard - Retrieve KPI dashboard data
 */
export const getDashboard = (_req: Request, res: Response): void => {
  try {
    const kpis = simulation.getKPIs()
    logger.info('Dashboard KPIs retrieved')
    res.json(successResponse(kpis, 'Dashboard data retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch dashboard data', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve dashboard data', 500))
  }
}

/**
 * GET /charts - Retrieve chart data for analytics
 * Supports query param: timeRange (today, week, month) — currently returns same data for all ranges
 */
export const getCharts = (req: Request, res: Response): void => {
  try {
    const timeRange = (req.query.timeRange as string) || 'today'
    const validRanges = ['today', 'week', 'month']

    if (!validRanges.includes(timeRange)) {
      res.status(400).json(errorResponse(`Invalid timeRange. Must be one of: ${validRanges.join(', ')}`, 400))
      return
    }

    const chartData = simulation.getChartData()
    logger.info(`Chart data retrieved for timeRange: ${timeRange}`)
    res.json(successResponse({ ...chartData, timeRange }, 'Chart data retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch chart data', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve chart data', 500))
  }
}

/**
 * GET /predictions - Generate predictive analytics
 */
export const getPredictions = async (_req: Request, res: Response): Promise<void> => {
  try {
    const predictions = await analyticsService.generatePredictions()
    logger.info('Predictive analytics generated')
    res.json(successResponse(predictions, 'Predictions generated successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to generate predictions', { error: message })
    res.status(500).json(errorResponse('Failed to generate predictions', 500))
  }
}

/**
 * GET /leaderboard - Retrieve fleet efficiency leaderboard
 */
export const getLeaderboard = (_req: Request, res: Response): void => {
  try {
    const leaderboard = simulation.getLeaderboard()
    res.json(successResponse(leaderboard, 'Leaderboard retrieved'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to get leaderboard', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve leaderboard', 500))
  }
}

/**
 * POST /query - Natural language analytics query powered by Gemini AI
 */
export const queryAnalytics = async (req: Request, res: Response): Promise<void> => {
  try {
    const { question } = req.body as { question?: string }
    if (!question || typeof question !== 'string' || question.trim().length === 0) {
      res.status(400).json(errorResponse('Question is required and must be a non-empty string', 400))
      return
    }
    const result = await geminiAI.queryAnalytics(question.trim())
    res.json(successResponse(result, 'Analytics query processed'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Analytics query failed', { error: message })
    res.status(500).json(errorResponse('Failed to process analytics query', 500))
  }
}

/**
 * GET /shift-report - Generate shift handoff report
 */
export const getShiftReport = (_req: Request, res: Response): void => {
  try {
    const robots = simulation.getRobots()
    const tasks = simulation.getTasks()
    const alerts = simulation.getAlerts()
    const kpis = simulation.getKPIs()
    const state = simulation.getState()

    const completedTasks = tasks.filter(t => t.status === 'completed')
    const failedTasks = tasks.filter(t => t.status === 'failed')
    const pendingTasks = tasks.filter(t => t.status === 'pending')

    // Top performing robot (most completed tasks)
    const robotTaskCounts = robots.map(r => ({
      id: r.id,
      name: r.name,
      completed: r.totalTasksCompleted,
      successRate: r.successRate,
      battery: r.battery,
      status: r.status,
    }))
    const topRobot = [...robotTaskCounts].sort((a, b) => b.completed - a.completed)[0] || null
    const worstRobot = [...robotTaskCounts].sort((a, b) => a.successRate - b.successRate)[0] || null

    const criticalAlerts = alerts.filter(a => a.severity === 'critical')
    const warningAlerts = alerts.filter(a => a.severity === 'warning')

    const report = {
      generatedAt: new Date().toISOString(),
      shiftStart: state.startedAt,
      shiftDuration: `${Math.round((Date.now() - new Date(state.startedAt).getTime()) / 60000)} minutes`,
      summary: {
        totalTasks: tasks.length,
        tasksCompleted: completedTasks.length,
        tasksFailed: failedTasks.length,
        tasksPending: pendingTasks.length,
        alertsRaised: alerts.length,
        criticalAlerts: criticalAlerts.length,
        warningAlerts: warningAlerts.length,
        robotsUsed: robots.length,
        successRate: kpis.successRate,
        avgDeliveryTime: kpis.avgDeliveryTime,
        fleetUtilization: kpis.fleetUtilization,
      },
      topPerformer: topRobot,
      worstPerformer: worstRobot,
      robotStatuses: robotTaskCounts,
      criticalEvents: criticalAlerts.slice(0, 10).map(a => ({
        id: a.id,
        message: a.message,
        severity: a.severity,
        timestamp: a.timestamp,
        robotName: a.robotName,
      })),
      recommendations: [
        criticalAlerts.length > 0 ? `Address ${criticalAlerts.length} critical alert(s) before next shift` : 'No critical alerts - fleet is healthy',
        worstRobot && worstRobot.successRate < 95 ? `Schedule maintenance for ${worstRobot.name} (${worstRobot.successRate}% success rate)` : 'All robots performing within normal parameters',
        pendingTasks.length > 3 ? `${pendingTasks.length} tasks still pending - consider assigning more robots` : 'Task queue is manageable',
        `Fleet utilization at ${kpis.fleetUtilization}% - ${kpis.fleetUtilization > 80 ? 'consider adding capacity' : 'healthy utilization level'}`,
      ],
    }

    logger.info('Shift report generated')
    res.json(successResponse(report, 'Shift report generated successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to generate shift report', { error: message })
    res.status(500).json(errorResponse('Failed to generate shift report', 500))
  }
}

/**
 * GET /insights - AI-powered fleet insights
 */
export const getInsights = async (_req: Request, res: Response): Promise<void> => {
  try {
    const insights = await geminiAI.generateInsights()
    logger.info('Fleet insights generated')
    res.json(successResponse(insights, 'Fleet insights generated successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to generate fleet insights', { error: message })
    res.status(500).json(errorResponse('Failed to generate fleet insights', 500))
  }
}

/**
 * POST /what-if - What-if scenario simulation
 */
export const runWhatIf = (req: Request, res: Response): void => {
  try {
    const { robotCount, taskFrequency, speedMultiplier, failureRate, emergencyProbability } = req.body as {
      robotCount?: number
      taskFrequency?: string
      speedMultiplier?: number
      failureRate?: number
      emergencyProbability?: number
    }

    const robots = simulation.getRobots()
    const kpis = simulation.getKPIs()
    const tasks = simulation.getTasks()
    const completedTasks = tasks.filter(t => t.status === 'completed')

    const currentRobotCount = robots.length
    const simRobotCount = robotCount ?? currentRobotCount
    const simSpeedMult = speedMultiplier ?? 1
    const simFailureRate = (failureRate ?? 5) / 100
    const simEmergencyProb = (emergencyProbability ?? 5) / 100

    const freqMultiplier = taskFrequency === 'low' ? 0.5 : taskFrequency === 'high' ? 1.5 : taskFrequency === 'extreme' ? 2.5 : 1

    // Current metrics
    const currentAvgCompletionTime = kpis.avgDeliveryTime || 4
    const currentUtilization = kpis.fleetUtilization || 50
    const currentTasksPerHour = completedTasks.length > 0 ? Math.round(completedTasks.length / Math.max(1, (Date.now() - new Date(tasks[tasks.length - 1]?.createdAt || Date.now()).getTime()) / 3600000)) : 8
    const currentFailures = tasks.filter(t => t.status === 'failed').length

    // Projected metrics
    const robotRatio = simRobotCount / Math.max(currentRobotCount, 1)
    const projectedAvgCompletionTime = Math.max(1, currentAvgCompletionTime / simSpeedMult * (freqMultiplier / Math.max(robotRatio, 0.5)))
    const projectedUtilization = Math.min(100, currentUtilization * freqMultiplier / robotRatio)
    const projectedTasksPerHour = Math.round(currentTasksPerHour * robotRatio * simSpeedMult / freqMultiplier)
    const projectedFailures = Math.round((currentFailures || 1) * simFailureRate * 20 * freqMultiplier)
    const bottleneck = projectedUtilization > 90 ? 'Robot capacity' : simFailureRate > 0.2 ? 'High failure rate' : projectedAvgCompletionTime > 8 ? 'Slow delivery times' : simEmergencyProb > 0.15 ? 'Emergency interruptions' : 'None identified'

    const result = {
      current: {
        avgCompletionTime: Math.round(currentAvgCompletionTime * 10) / 10,
        fleetUtilization: Math.round(currentUtilization * 10) / 10,
        tasksPerHour: currentTasksPerHour,
        estimatedFailures: currentFailures,
        bottleneck: 'N/A',
      },
      projected: {
        avgCompletionTime: Math.round(projectedAvgCompletionTime * 10) / 10,
        fleetUtilization: Math.round(projectedUtilization * 10) / 10,
        tasksPerHour: projectedTasksPerHour,
        estimatedFailures: projectedFailures,
        bottleneck,
      },
      scenarioParams: {
        robotCount: simRobotCount,
        taskFrequency: taskFrequency ?? 'medium',
        speedMultiplier: simSpeedMult,
        failureRate: (failureRate ?? 5),
        emergencyProbability: (emergencyProbability ?? 5),
      },
    }

    logger.info('What-if simulation completed')
    res.json(successResponse(result, 'What-if simulation completed'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('What-if simulation failed', { error: message })
    res.status(500).json(errorResponse('Failed to run what-if simulation', 500))
  }
}

/**
 * GET /export - Retrieve data for export (tasks, alerts, logs, or analytics)
 */
export const getExportData = (_req: Request, res: Response): void => {
  try {
    const type = (_req.query.type as string) || 'tasks'
    let data: unknown
    switch (type) {
      case 'tasks':
        data = simulation.getTasks()
        break
      case 'alerts':
        data = simulation.getAlerts()
        break
      case 'logs':
        data = simulation.getLogs({ limit: 500 })
        break
      case 'analytics':
        data = { kpis: simulation.getKPIs(), chartData: simulation.getChartData() }
        break
      default:
        data = simulation.getTasks()
    }
    res.json(successResponse(data, `Export data (${type}) retrieved`))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to get export data', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve export data', 500))
  }
}

/**
 * GET /anomalies - Retrieve AI-detected anomalies
 */
export const getAnomalies = (_req: Request, res: Response): void => {
  try {
    const anomalies = simulation.getAnomalies()
    res.json(successResponse(anomalies, 'Anomalies retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch anomalies', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve anomalies', 500))
  }
}

/**
 * GET /sla - Retrieve SLA compliance metrics
 */
export const getSLAMetrics = (_req: Request, res: Response): void => {
  try {
    const metrics = simulation.getSLAMetrics()
    res.json(successResponse(metrics, 'SLA metrics retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch SLA metrics', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve SLA metrics', 500))
  }
}

/**
 * GET /timeline-comparison - Compare fleet performance across two time periods
 */
export const getTimelineComparison = (req: Request, res: Response): void => {
  try {
    const period1 = (req.query.period1 as string) || 'last_hour'
    const period2 = (req.query.period2 as string) || 'last_24h'
    const validPeriods = ['last_hour', 'last_4h', 'last_8h', 'last_24h']

    if (!validPeriods.includes(period1) || !validPeriods.includes(period2)) {
      res.status(400).json(errorResponse(`Invalid period. Must be one of: ${validPeriods.join(', ')}`, 400))
      return
    }

    const comparison = simulation.getTimelineComparison(period1, period2)
    logger.info(`Timeline comparison generated: ${period1} vs ${period2}`)
    res.json(successResponse(comparison, 'Timeline comparison retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to generate timeline comparison', { error: message })
    res.status(500).json(errorResponse('Failed to generate timeline comparison', 500))
  }
}

/**
 * GET /energy - Retrieve fleet energy metrics
 */
export const getEnergyMetrics = (_req: Request, res: Response): void => {
  try {
    const metrics = simulation.getEnergyMetrics()
    logger.info('Energy metrics retrieved')
    res.json(successResponse(metrics, 'Energy metrics retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch energy metrics', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve energy metrics', 500))
  }
}

// ---------------------------------------------------------------------------
// Incident Reports
// ---------------------------------------------------------------------------

/**
 * GET /incidents - Retrieve all incident reports
 */
export const getIncidentReports = (_req: Request, res: Response): void => {
  try {
    const reports = simulation.getIncidentReports()
    logger.info(`Fetched ${reports.length} incident reports`)
    res.json(successResponse(reports, 'Incident reports retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch incident reports', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve incident reports', 500))
  }
}

/**
 * POST /incidents/generate - Manually trigger incident report generation
 */
export const generateIncidentReport = (req: Request, res: Response): void => {
  try {
    const { type, triggerId } = req.body as {
      type?: 'collision' | 'task_failure' | 'sla_breach' | 'geofence_violation' | 'robot_error' | 'battery_critical'
      triggerId?: string
    }

    if (!type || !triggerId) {
      res.status(400).json(errorResponse('type and triggerId are required', 400))
      return
    }

    const validTypes = ['collision', 'task_failure', 'sla_breach', 'geofence_violation', 'robot_error', 'battery_critical']
    if (!validTypes.includes(type)) {
      res.status(400).json(errorResponse(`Invalid type. Must be one of: ${validTypes.join(', ')}`, 400))
      return
    }

    const report = simulation.generateIncidentReport(type, triggerId)
    logger.info(`Incident report manually generated: ${report.title}`)
    res.status(201).json(successResponse(report, 'Incident report generated successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to generate incident report', { error: message })
    res.status(500).json(errorResponse('Failed to generate incident report', 500))
  }
}
