import { Request, Response } from 'express'
import { auditService } from '../services/audit.service'
import { successResponse, errorResponse } from '../utils/responses'
import { logger } from '../config/logger'
import type { AuditCategory } from '../services/audit.service'

const VALID_CATEGORIES: AuditCategory[] = ['auth', 'task', 'robot', 'emergency', 'system', 'settings']

/**
 * GET / - Retrieve audit log with optional filters
 */
export const getAuditLog = (req: Request, res: Response): void => {
  try {
    const { category, limit, offset, userId, dateFrom, dateTo } = req.query

    const filters: {
      category?: AuditCategory
      limit?: number
      offset?: number
      userId?: string
      dateFrom?: string
      dateTo?: string
    } = {}

    if (category && typeof category === 'string') {
      if (VALID_CATEGORIES.includes(category as AuditCategory)) {
        filters.category = category as AuditCategory
      }
    }

    if (limit && typeof limit === 'string') {
      filters.limit = Math.min(100, Math.max(1, parseInt(limit, 10) || 50))
    }

    if (offset && typeof offset === 'string') {
      filters.offset = Math.max(0, parseInt(offset, 10) || 0)
    }

    if (userId && typeof userId === 'string') {
      filters.userId = userId
    }

    if (dateFrom && typeof dateFrom === 'string') {
      filters.dateFrom = dateFrom
    }

    if (dateTo && typeof dateTo === 'string') {
      filters.dateTo = dateTo
    }

    const result = auditService.getAuditLog(filters)
    logger.info(`Fetched audit log: ${result.entries.length} entries (total ${result.total})`)
    res.json(successResponse(result, 'Audit log retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch audit log', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve audit log', 500))
  }
}

/**
 * GET /stats - Retrieve audit statistics
 */
export const getAuditStats = (_req: Request, res: Response): void => {
  try {
    const stats = auditService.getAuditStats()
    logger.info('Fetched audit stats')
    res.json(successResponse(stats, 'Audit statistics retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch audit stats', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve audit statistics', 500))
  }
}
