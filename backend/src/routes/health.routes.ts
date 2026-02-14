import { Router, Request, Response } from 'express'
import { successResponse } from '../utils/responses'
import { getAverageResponseTime } from '../middleware/responseTime.middleware'
import { simulation } from '../services/simulation.service'
import { getIO } from '../websocket/handler'
import { environment } from '../config/environment'

const router = Router()
const serverStartTime = Date.now()

router.get('/', (_req: Request, res: Response) => {
  res.json(
    successResponse({
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    })
  )
})

/**
 * GET /api/health/detailed
 * Comprehensive system health metrics for the dashboard
 */
router.get('/detailed', (_req: Request, res: Response) => {
  try {
    // Server uptime
    const uptimeSeconds = process.uptime()

    // Memory usage
    const mem = process.memoryUsage()
    const memoryUsage = {
      rss: Math.round(mem.rss / 1024 / 1024 * 100) / 100,
      heapTotal: Math.round(mem.heapTotal / 1024 / 1024 * 100) / 100,
      heapUsed: Math.round(mem.heapUsed / 1024 / 1024 * 100) / 100,
      external: Math.round(mem.external / 1024 / 1024 * 100) / 100,
      heapUsagePercent: Math.round((mem.heapUsed / mem.heapTotal) * 10000) / 100,
    }

    // API response time (average of last 100 requests)
    const avgResponseTime = getAverageResponseTime()

    // WebSocket connections count
    let wsConnectionsCount = 0
    try {
      const io = getIO()
      wsConnectionsCount = io.engine?.clientsCount ?? 0
    } catch {
      wsConnectionsCount = 0
    }

    // Simulation status
    const simState = simulation.getState()
    const simulationStatus = {
      running: simState.isRunning,
      paused: false,
      tickCount: simState.tickCount,
      startedAt: simState.startedAt,
    }

    // Gemini API status
    const geminiStatus = environment.geminiApiKey && environment.geminiApiKey.length > 0
      ? 'available'
      : 'mock'

    // Robots, tasks, alerts counts
    const robots = simulation.getRobots()
    const totalRobots = robots.length
    const activeRobots = robots.filter(r => r.status === 'active').length

    const taskCounts = simulation.getTaskCount()
    const activeTasks = taskCounts.inProgress + taskCounts.pending

    const alerts = simulation.getAlerts()
    const alertsCount = alerts.length
    const unacknowledgedAlerts = alerts.filter(a => !a.acknowledged).length
    const criticalAlerts = alerts.filter(a => a.severity === 'critical' && !a.acknowledged).length

    // Node.js version
    const nodeVersion = process.version

    // --- Overall health score (0 to 100) ---
    // Weighted metrics:
    //   Memory health (25%): 100 if heap usage < 60%, linear drop to 0 at 95%
    //   Response time health (25%): 100 if < 100ms, linear drop to 0 at 2000ms
    //   WebSocket health (15%): 100 if >= 1 connection, 50 if 0
    //   Simulation health (20%): 100 if running, 30 if not
    //   Alert health (15%): 100 if no critical unacknowledged, drops with each one

    const memHealth = memoryUsage.heapUsagePercent < 60
      ? 100
      : Math.max(0, 100 - ((memoryUsage.heapUsagePercent - 60) / 35) * 100)

    const rtHealth = avgResponseTime < 100
      ? 100
      : Math.max(0, 100 - ((avgResponseTime - 100) / 1900) * 100)

    const wsHealth = wsConnectionsCount > 0 ? 100 : 50

    const simHealth = simState.isRunning ? 100 : 30

    const alertHealth = Math.max(0, 100 - criticalAlerts * 20)

    const healthScore = Math.round(
      memHealth * 0.25 +
      rtHealth * 0.25 +
      wsHealth * 0.15 +
      simHealth * 0.20 +
      alertHealth * 0.15
    )

    res.json(
      successResponse({
        timestamp: new Date().toISOString(),
        uptime: uptimeSeconds,
        serverStartedAt: new Date(serverStartTime).toISOString(),
        memoryUsage,
        avgResponseTime,
        wsConnectionsCount,
        simulationStatus,
        geminiStatus,
        totalRobots,
        activeRobots,
        activeTasks,
        totalTasks: taskCounts.total,
        alertsCount,
        unacknowledgedAlerts,
        criticalAlerts,
        nodeVersion,
        healthScore,
      }, 'Detailed health metrics retrieved')
    )
  } catch (err) {
    res.status(500).json({
      success: false,
      message: 'Failed to retrieve health metrics',
      statusCode: 500,
    })
  }
})

export default router
