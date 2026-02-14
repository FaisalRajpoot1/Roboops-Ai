import { Request, Response } from 'express'
import { simulation } from '../services/simulation.service'
import { successResponse, errorResponse } from '../utils/responses'
import { logger } from '../config/logger'

/**
 * GET / - Retrieve all alerts with optional filtering and pagination
 * Query params: severity, acknowledged, search, page, limit
 */
export const getAllAlerts = (req: Request, res: Response): void => {
  try {
    const { severity, acknowledged, search } = req.query
    const page = Math.max(1, parseInt(req.query.page as string, 10) || 1)
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit as string, 10) || 20))

    // Parse acknowledged query param into boolean or undefined
    let acknowledgedFilter: boolean | undefined
    if (acknowledged === 'true') acknowledgedFilter = true
    else if (acknowledged === 'false') acknowledgedFilter = false

    const allAlerts = simulation.getAlerts({
      severity: severity as string | undefined,
      acknowledged: acknowledgedFilter,
      search: search as string | undefined,
    })

    const total = allAlerts.length
    const totalPages = Math.ceil(total / limit)
    const offset = (page - 1) * limit
    const paginatedAlerts = allAlerts.slice(offset, offset + limit)

    logger.info(`Fetched ${paginatedAlerts.length} alerts (page ${page}/${totalPages})`)

    res.json({
      success: true,
      message: 'Alerts retrieved successfully',
      data: paginatedAlerts,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch alerts', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve alerts', 500))
  }
}

/**
 * POST /:id/acknowledge - Acknowledge a single alert
 */
export const acknowledgeAlert = (req: Request, res: Response): void => {
  try {
    const { id } = req.params

    const alert = simulation.acknowledgeAlert(id)
    logger.info(`Alert acknowledged: ${id}`)
    res.json(successResponse(alert, 'Alert acknowledged successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'

    if (message.includes('not found')) {
      logger.warn(`Acknowledge failed - alert not found: ${req.params.id}`)
      res.status(404).json(errorResponse(message, 404))
      return
    }

    logger.error('Failed to acknowledge alert', { error: message })
    res.status(500).json(errorResponse('Failed to acknowledge alert', 500))
  }
}

/**
 * POST /acknowledge-all - Acknowledge all unacknowledged alerts
 */
export const acknowledgeAll = (_req: Request, res: Response): void => {
  try {
    const count = simulation.acknowledgeAllAlerts()
    logger.info(`All alerts acknowledged (${count} alerts updated)`)
    res.json(successResponse({ acknowledgedCount: count }, `${count} alerts acknowledged successfully`))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to acknowledge all alerts', { error: message })
    res.status(500).json(errorResponse('Failed to acknowledge all alerts', 500))
  }
}

// In-memory store for custom alert rules
let customAlertRules: Array<{
  id: string
  name: string
  metric: string
  condition: string
  threshold: number
  severity: string
  enabled: boolean
  createdAt: string
}> = []

/**
 * GET /rules - Get custom alert rules
 */
export const getCustomRules = (_req: Request, res: Response): void => {
  try {
    logger.info(`Fetched ${customAlertRules.length} custom alert rules`)
    res.json(successResponse(customAlertRules, 'Custom alert rules retrieved'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch custom rules', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve custom alert rules', 500))
  }
}

/**
 * POST /rules - Save custom alert rules
 */
export const saveCustomRules = (req: Request, res: Response): void => {
  try {
    const rules = req.body
    if (!Array.isArray(rules)) {
      res.status(400).json(errorResponse('Rules must be an array', 400))
      return
    }
    customAlertRules = rules
    logger.info(`Saved ${rules.length} custom alert rules`)
    res.json(successResponse(customAlertRules, 'Custom alert rules saved'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to save custom rules', { error: message })
    res.status(500).json(errorResponse('Failed to save custom alert rules', 500))
  }
}

/**
 * GET /stats - Get alert statistics
 */
export const getAlertStats = (_req: Request, res: Response): void => {
  try {
    const allAlerts = simulation.getAlerts()

    const stats = {
      total: allAlerts.length,
      critical: allAlerts.filter((a) => a.severity === 'critical').length,
      warning: allAlerts.filter((a) => a.severity === 'warning').length,
      info: allAlerts.filter((a) => a.severity === 'info').length,
      unacknowledged: allAlerts.filter((a) => !a.acknowledged).length,
    }

    logger.info('Alert stats retrieved')
    res.json(successResponse(stats, 'Alert statistics retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch alert stats', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve alert statistics', 500))
  }
}
