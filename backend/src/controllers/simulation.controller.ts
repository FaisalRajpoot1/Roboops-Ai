import { Request, Response } from 'express'
import { simulation } from '../services/simulation.service'
import { successResponse, errorResponse } from '../utils/responses'
import { logger } from '../config/logger'

/**
 * POST /pause - Pause the simulation loop
 */
export const pauseSimulation = (_req: Request, res: Response): void => {
  try {
    simulation.pause()
    const status = simulation.getSimulationStatus()
    logger.info('Simulation paused via API')
    res.json(successResponse(status, 'Simulation paused'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to pause simulation', { error: message })
    res.status(500).json(errorResponse('Failed to pause simulation', 500))
  }
}

/**
 * POST /resume - Resume the simulation loop
 */
export const resumeSimulation = (_req: Request, res: Response): void => {
  try {
    simulation.resume()
    const status = simulation.getSimulationStatus()
    logger.info('Simulation resumed via API')
    res.json(successResponse(status, 'Simulation resumed'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to resume simulation', { error: message })
    res.status(500).json(errorResponse('Failed to resume simulation', 500))
  }
}

/**
 * POST /speed - Set the simulation speed multiplier
 * Body: { speed: 1 | 2 | 5 | 10 }
 */
export const setSimulationSpeed = (req: Request, res: Response): void => {
  try {
    const { speed } = req.body

    if (speed === undefined || speed === null) {
      res.status(400).json(errorResponse('Speed multiplier is required', 400))
      return
    }

    const allowed = [1, 2, 5, 10]
    if (!allowed.includes(speed)) {
      res.status(400).json(errorResponse(`Invalid speed. Allowed values: ${allowed.join(', ')}`, 400))
      return
    }

    simulation.setSpeed(speed)
    const status = simulation.getSimulationStatus()
    logger.info(`Simulation speed set to ${speed}x via API`)
    res.json(successResponse(status, `Simulation speed set to ${speed}x`))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to set simulation speed', { error: message })
    res.status(500).json(errorResponse('Failed to set simulation speed', 500))
  }
}

/**
 * POST /reset - Reset all robots to starting positions/battery
 */
export const resetSimulation = (_req: Request, res: Response): void => {
  try {
    simulation.reset()
    const status = simulation.getSimulationStatus()
    logger.info('Simulation reset via API')
    res.json(successResponse(status, 'Simulation reset to initial state'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to reset simulation', { error: message })
    res.status(500).json(errorResponse('Failed to reset simulation', 500))
  }
}

/**
 * POST /trigger-failure - Inject a failure into a random robot
 */
export const triggerFailure = (_req: Request, res: Response): void => {
  try {
    const result = simulation.triggerFailure()

    if (!result) {
      res.status(400).json(errorResponse('No active or idle robots available for failure injection', 400))
      return
    }

    logger.info(`Failure injected into ${result.robotName} via API`)
    res.json(successResponse(result, `Failure injected into ${result.robotName}: ${result.failureMessage}`))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to trigger failure', { error: message })
    res.status(500).json(errorResponse('Failed to trigger failure', 500))
  }
}

/**
 * GET /status - Get current simulation status
 */
export const getSimulationStatus = (_req: Request, res: Response): void => {
  try {
    const status = simulation.getSimulationStatus()
    res.json(successResponse(status, 'Simulation status retrieved'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to get simulation status', { error: message })
    res.status(500).json(errorResponse('Failed to get simulation status', 500))
  }
}
