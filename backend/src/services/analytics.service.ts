import { simulation } from './simulation.service'
import { geminiAI } from './geminiAI.service'
import { logger } from '../config/logger'

class AnalyticsService {
  async generatePredictions() {
    const robots = simulation.getRobots()
    const tasks = simulation.getTasks()
    const alerts = simulation.getAlerts()

    const completedTasks = tasks.filter(t => t.status === 'completed')
    const failedTasks = tasks.filter(t => t.status === 'failed')
    const pendingTasks = tasks.filter(t => t.status === 'pending')
    const inProgressTasks = tasks.filter(t => t.status === 'in_progress')

    const avgDeliveryTime = completedTasks.length > 0
      ? completedTasks.reduce((s, t) => s + (t.actualTime || t.estimatedTime || 180), 0) / completedTasks.length / 60
      : 0

    const historicalData = {
      robots: robots.map(r => ({
        id: r.id,
        name: r.name,
        battery: r.battery,
        status: r.status,
        successRate: r.successRate,
        totalTasksCompleted: r.totalTasksCompleted,
        maintenanceRequired: r.maintenanceRequired,
        chargeCycles: r.chargeCycles,
      })),
      taskStats: {
        total: tasks.length,
        completed: completedTasks.length,
        failed: failedTasks.length,
        pending: pendingTasks.length,
        inProgress: inProgressTasks.length,
      },
      avgDeliveryTime: Math.round(avgDeliveryTime * 100) / 100,
      alerts: {
        critical: alerts.filter(a => a.severity === 'critical').length,
        warning: alerts.filter(a => a.severity === 'warning').length,
        info: alerts.filter(a => a.severity === 'info').length,
      },
    }

    try {
      return await geminiAI.predictFleetMetrics(historicalData)
    } catch (err) {
      logger.error('Analytics predictions failed', { error: err })
      throw err
    }
  }
}

export const analyticsService = new AnalyticsService()
