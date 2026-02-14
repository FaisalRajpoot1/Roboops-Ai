import { Request, Response } from 'express'
import { simulation } from '../services/simulation.service'
import { successResponse, errorResponse } from '../utils/responses'
import { logger } from '../config/logger'

/**
 * GET / - Retrieve logs with optional filtering, limit, and offset
 * Query params: level, robotId, taskId, search, limit (default 100), offset (default 0)
 */
export const getLogs = (req: Request, res: Response): void => {
  try {
    const { level, robotId, taskId, search, dateFrom, dateTo } = req.query
    const limit = Math.max(1, Math.min(500, parseInt(req.query.limit as string, 10) || 100))
    const offset = Math.max(0, parseInt(req.query.offset as string, 10) || 0)

    const allLogs = simulation.getLogs({
      level: level as string | undefined,
      robotId: robotId as string | undefined,
      taskId: taskId as string | undefined,
      search: search as string | undefined,
      dateFrom: dateFrom as string | undefined,
      dateTo: dateTo as string | undefined,
    })

    const total = allLogs.length
    const paginatedLogs = allLogs.slice(offset, offset + limit)

    logger.info(`Fetched ${paginatedLogs.length} logs (offset ${offset}, limit ${limit}, total ${total})`)

    res.json({
      success: true,
      message: 'Logs retrieved successfully',
      data: paginatedLogs,
      pagination: {
        offset,
        limit,
        total,
        hasMore: offset + limit < total,
      },
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch logs', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve logs', 500))
  }
}

/**
 * GET /stats - Get log statistics (count per level)
 */
export const getLogStats = (_req: Request, res: Response): void => {
  try {
    const allLogs = simulation.getLogs()

    const stats = {
      error: allLogs.filter((l) => l.level === 'ERROR').length,
      warn: allLogs.filter((l) => l.level === 'WARN').length,
      info: allLogs.filter((l) => l.level === 'INFO').length,
      debug: allLogs.filter((l) => l.level === 'DEBUG').length,
      total: allLogs.length,
    }

    logger.info('Log stats retrieved')
    res.json(successResponse(stats, 'Log statistics retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch log stats', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve log statistics', 500))
  }
}
