import { Request, Response } from 'express'
import { simulation } from '../services/simulation.service'
import { successResponse, errorResponse } from '../utils/responses'
import { logger } from '../config/logger'
import { auditService } from '../services/audit.service'

export const activateEmergency = (_req: Request, res: Response): void => {
  try {
    const result = simulation.activateEmergency()
    logger.info('Emergency mode activation requested', result)
    auditService.log({ action: 'emergency_activated', category: 'emergency', details: 'Emergency mode activated' })
    res.json(successResponse(result, result.message))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to activate emergency', { error: message })
    res.status(500).json(errorResponse('Failed to activate emergency mode', 500))
  }
}

export const deactivateEmergency = (_req: Request, res: Response): void => {
  try {
    const result = simulation.deactivateEmergency()
    logger.info('Emergency mode deactivation requested', result)
    auditService.log({ action: 'emergency_deactivated', category: 'emergency', details: 'Emergency mode deactivated' })
    res.json(successResponse(result, result.message))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to deactivate emergency', { error: message })
    res.status(500).json(errorResponse('Failed to deactivate emergency mode', 500))
  }
}

export const getEmergencyStatus = (_req: Request, res: Response): void => {
  try {
    const status = simulation.getEmergencyStatus()
    res.json(successResponse(status, 'Emergency status retrieved'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to get emergency status', { error: message })
    res.status(500).json(errorResponse('Failed to get emergency status', 500))
  }
}
