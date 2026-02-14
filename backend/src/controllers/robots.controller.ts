import { Request, Response } from 'express'
import { simulation } from '../services/simulation.service'
import { successResponse, errorResponse } from '../utils/responses'
import { logger } from '../config/logger'

/**
 * GET / - Retrieve all robots
 */
export const getAllRobots = (_req: Request, res: Response): void => {
  try {
    const robots = simulation.getRobots()
    logger.info(`Fetched ${robots.length} robots`)
    res.json(successResponse(robots, 'Robots retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch robots', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve robots', 500))
  }
}

/**
 * GET /:id - Retrieve a single robot by ID
 */
export const getRobotById = (req: Request, res: Response): void => {
  try {
    const { id } = req.params
    const robot = simulation.getRobot(id)

    if (!robot) {
      logger.warn(`Robot not found: ${id}`)
      res.status(404).json(errorResponse(`Robot with id '${id}' not found`, 404))
      return
    }

    logger.info(`Fetched robot: ${robot.name} (${id})`)
    res.json(successResponse(robot, 'Robot retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch robot by id', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve robot', 500))
  }
}

/**
 * PUT /:id - Update a robot's status/position (manual override)
 */
export const updateRobot = (req: Request, res: Response): void => {
  try {
    const { id } = req.params
    const updates = req.body

    const existing = simulation.getRobot(id)
    if (!existing) {
      logger.warn(`Update failed - robot not found: ${id}`)
      res.status(404).json(errorResponse(`Robot with id '${id}' not found`, 404))
      return
    }

    // Only allow safe fields to be updated
    const allowedFields = ['status', 'battery', 'position', 'speed', 'location', 'currentTask', 'currentTaskName'] as const
    const sanitized: Record<string, unknown> = {}
    for (const field of allowedFields) {
      if (updates[field] !== undefined) {
        sanitized[field] = updates[field]
      }
    }

    if (Object.keys(sanitized).length === 0) {
      res.status(400).json(errorResponse('No valid fields provided for update', 400))
      return
    }

    const updated = simulation.updateRobot(id, sanitized)

    logger.info(`Robot updated: ${id}`, { fields: Object.keys(sanitized) })
    res.json(successResponse(updated, 'Robot updated successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to update robot', { error: message })
    res.status(500).json(errorResponse('Failed to update robot', 500))
  }
}

/**
 * POST /:id/command - Unified command endpoint
 * Accepts: { command: 'start' | 'stop' | 'pause' | 'resume' | 'return_to_charge' }
 */
export const sendCommand = (req: Request, res: Response): void => {
  try {
    const { id } = req.params
    const { command } = req.body

    const robot = simulation.getRobot(id)
    if (!robot) {
      res.status(404).json(errorResponse(`Robot with id '${id}' not found`, 404))
      return
    }

    if (!command) {
      res.status(400).json(errorResponse('Command is required', 400))
      return
    }

    let updated
    switch (command) {
      case 'start':
      case 'resume':
        updated = simulation.updateRobot(id, { status: 'active' })
        break
      case 'stop':
        if (robot.currentTask) {
          const task = simulation.getTask(robot.currentTask)
          if (task && task.status !== 'completed' && task.status !== 'cancelled') {
            simulation.cancelTask(robot.currentTask)
          }
        }
        updated = simulation.updateRobot(id, { status: 'idle', currentTask: null, currentTaskName: null })
        break
      case 'pause':
        updated = simulation.updateRobot(id, { status: 'idle' })
        break
      case 'return_to_charge':
        updated = simulation.updateRobot(id, { status: 'charging', currentTask: null, currentTaskName: null })
        break
      default:
        res.status(400).json(errorResponse(`Unknown command: ${command}`, 400))
        return
    }

    logger.info(`Command '${command}' sent to robot: ${robot.name} (${id})`)
    res.json(successResponse(updated, `Command '${command}' executed successfully`))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to execute robot command', { error: message })
    res.status(500).json(errorResponse('Failed to execute command', 500))
  }
}

/**
 * POST /:id/charge - Send a robot to charging station
 */
export const sendToCharge = (req: Request, res: Response): void => {
  try {
    const { id } = req.params

    const robot = simulation.getRobot(id)
    if (!robot) {
      logger.warn(`Charge command failed - robot not found: ${id}`)
      res.status(404).json(errorResponse(`Robot with id '${id}' not found`, 404))
      return
    }

    if (robot.status === 'charging') {
      res.status(400).json(errorResponse('Robot is already charging', 400))
      return
    }

    const updated = simulation.updateRobot(id, {
      status: 'charging',
      currentTask: null,
      currentTaskName: null,
    })

    logger.info(`Robot sent to charge: ${robot.name} (${id})`)
    res.json(successResponse(updated, 'Robot sent to charging station'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to send robot to charge', { error: message })
    res.status(500).json(errorResponse('Failed to send robot to charge', 500))
  }
}

/**
 * POST /:id/stop - Emergency stop a robot
 */
export const emergencyStop = (req: Request, res: Response): void => {
  try {
    const { id } = req.params

    const robot = simulation.getRobot(id)
    if (!robot) {
      logger.warn(`Emergency stop failed - robot not found: ${id}`)
      res.status(404).json(errorResponse(`Robot with id '${id}' not found`, 404))
      return
    }

    // Cancel the robot's current task if one exists
    if (robot.currentTask) {
      const task = simulation.getTask(robot.currentTask)
      if (task && task.status !== 'completed' && task.status !== 'cancelled') {
        simulation.cancelTask(robot.currentTask)
        logger.info(`Emergency stop cancelled task: ${robot.currentTask}`)
      }
    }

    const updated = simulation.updateRobot(id, {
      status: 'idle',
      currentTask: null,
      currentTaskName: null,
    })

    logger.warn(`Emergency stop executed for robot: ${robot.name} (${id})`)
    res.json(successResponse(updated, 'Emergency stop executed successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to execute emergency stop', { error: message })
    res.status(500).json(errorResponse('Failed to execute emergency stop', 500))
  }
}

/**
 * GET /etas - Retrieve predictive ETAs for all active robots
 */
export const getRobotETAs = (_req: Request, res: Response): void => {
  try {
    const etas = simulation.getRobotETAs()
    res.json(successResponse(etas, 'Robot ETAs retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch robot ETAs', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve robot ETAs', 500))
  }
}

/**
 * GET /charging-schedule - Retrieve smart charging schedule
 */
export const getChargingSchedule = (_req: Request, res: Response): void => {
  try {
    const schedule = simulation.getChargingSchedule()
    res.json(successResponse(schedule, 'Charging schedule retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch charging schedule', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve charging schedule', 500))
  }
}

/**
 * POST /:id/request-charge - Queue a robot for smart charging
 */
export const requestCharge = (req: Request, res: Response): void => {
  try {
    const { id } = req.params
    const result = simulation.requestCharge(id)

    if (!result.success) {
      res.status(400).json(errorResponse(result.message, 400))
      return
    }

    logger.info(`Charge requested for robot: ${id}`)
    res.json(successResponse(result, result.message))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to request charge', { error: message })
    res.status(500).json(errorResponse('Failed to request charge', 500))
  }
}

// ---------------------------------------------------------------------------
// Maintenance
// ---------------------------------------------------------------------------

/**
 * GET /maintenance - Retrieve maintenance schedule for all robots
 */
export const getMaintenanceSchedule = (_req: Request, res: Response): void => {
  try {
    const schedule = simulation.getMaintenanceSchedule()
    logger.info(`Fetched maintenance schedule for ${schedule.length} robots`)
    res.json(successResponse(schedule, 'Maintenance schedule retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch maintenance schedule', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve maintenance schedule', 500))
  }
}

/**
 * POST /:id/maintenance - Perform maintenance on a robot
 */
export const performMaintenance = (req: Request, res: Response): void => {
  try {
    const { id } = req.params

    const robot = simulation.getRobot(id)
    if (!robot) {
      res.status(404).json(errorResponse(`Robot with id '${id}' not found`, 404))
      return
    }

    const success = simulation.performMaintenance(id)
    if (!success) {
      res.status(400).json(errorResponse('Failed to perform maintenance', 400))
      return
    }

    logger.info(`Maintenance performed on robot: ${robot.name} (${id})`)
    res.json(successResponse(null, `Maintenance performed on ${robot.name}`))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to perform maintenance', { error: message })
    res.status(500).json(errorResponse('Failed to perform maintenance', 500))
  }
}

// ---------------------------------------------------------------------------
// Route Optimizer
// ---------------------------------------------------------------------------

/**
 * GET /:id/routes - Get route options for a robot's active task
 */
export const getRouteOptions = (req: Request, res: Response): void => {
  try {
    const { id } = req.params

    const robot = simulation.getRobot(id)
    if (!robot) {
      res.status(404).json(errorResponse(`Robot with id '${id}' not found`, 404))
      return
    }

    const routes = simulation.getRouteOptions(id)
    if (!routes) {
      res.json(successResponse([], 'No active task — no routes to calculate'))
      return
    }

    logger.info(`Fetched ${routes.length} route options for robot ${robot.name}`)
    res.json(successResponse(routes, 'Route options retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to get route options', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve route options', 500))
  }
}

/**
 * POST /calculate-route - Calculate routes between two locations
 */
export const calculateRoute = (req: Request, res: Response): void => {
  try {
    const { fromLocation, toLocation, floor } = req.body

    if (!fromLocation || !toLocation) {
      res.status(400).json(errorResponse('fromLocation and toLocation are required', 400))
      return
    }

    const floorNum = typeof floor === 'number' ? floor : 1
    const routes = simulation.calculateRoute(fromLocation, toLocation, floorNum)

    logger.info(`Calculated ${routes.length} routes from "${fromLocation}" to "${toLocation}"`)
    res.json(successResponse(routes, 'Routes calculated successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to calculate route', { error: message })
    res.status(500).json(errorResponse('Failed to calculate route', 500))
  }
}

// ---------------------------------------------------------------------------
// Battery Life Predictions
// ---------------------------------------------------------------------------

/**
 * GET /battery-predictions - Get battery life predictions for all robots
 */
export const getBatteryPredictions = (_req: Request, res: Response): void => {
  try {
    const predictions = simulation.getBatteryPredictions()
    res.json(successResponse(predictions, 'Battery predictions retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to get battery predictions', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve battery predictions', 500))
  }
}

// ---------------------------------------------------------------------------
// Geofencing / Restricted Zones
// ---------------------------------------------------------------------------

/**
 * GET /zones - Retrieve all restricted zones
 */
export const getRestrictedZones = (_req: Request, res: Response): void => {
  try {
    const zones = simulation.getRestrictedZones()
    const violations = simulation.getGeofenceViolations()
    res.json(successResponse({ zones, violations }, 'Restricted zones retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch restricted zones', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve restricted zones', 500))
  }
}

/**
 * POST /zones - Add a new restricted zone
 */
export const addRestrictedZone = (req: Request, res: Response): void => {
  try {
    const { name, floor, x, y, radius, reason, activeHours } = req.body
    if (!name || floor === undefined || x === undefined || y === undefined || !radius) {
      res.status(400).json(errorResponse('Missing required fields: name, floor, x, y, radius', 400))
      return
    }
    const zone = simulation.addRestrictedZone({ name, floor, x, y, radius, reason: reason || '', activeHours })
    logger.info(`Restricted zone added: ${zone.name}`)
    res.status(201).json(successResponse(zone, 'Restricted zone added successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to add restricted zone', { error: message })
    res.status(500).json(errorResponse('Failed to add restricted zone', 500))
  }
}

/**
 * DELETE /zones/:id - Remove a restricted zone
 */
export const removeRestrictedZone = (req: Request, res: Response): void => {
  try {
    const { id } = req.params
    const removed = simulation.removeRestrictedZone(id)
    if (!removed) {
      res.status(404).json(errorResponse(`Restricted zone with id '${id}' not found`, 404))
      return
    }
    res.json(successResponse(null, 'Restricted zone removed successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to remove restricted zone', { error: message })
    res.status(500).json(errorResponse('Failed to remove restricted zone', 500))
  }
}

/**
 * PATCH /zones/:id/toggle - Toggle a restricted zone enabled/disabled
 */
export const toggleRestrictedZone = (req: Request, res: Response): void => {
  try {
    const { id } = req.params
    const zone = simulation.toggleRestrictedZone(id)
    if (!zone) {
      res.status(404).json(errorResponse(`Restricted zone with id '${id}' not found`, 404))
      return
    }
    res.json(successResponse(zone, `Restricted zone ${zone.enabled ? 'enabled' : 'disabled'}`))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to toggle restricted zone', { error: message })
    res.status(500).json(errorResponse('Failed to toggle restricted zone', 500))
  }
}

// ---------------------------------------------------------------------------
// Speed Limit Zones
// ---------------------------------------------------------------------------

/**
 * GET /speed-zones - Retrieve all speed zones
 */
export const getSpeedZones = (_req: Request, res: Response): void => {
  try {
    const zones = simulation.getSpeedZones()
    res.json(successResponse(zones, 'Speed zones retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch speed zones', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve speed zones', 500))
  }
}

/**
 * POST /speed-zones - Add a new speed zone
 */
export const addSpeedZone = (req: Request, res: Response): void => {
  try {
    const { name, floor, x, y, radius, maxSpeed, reason } = req.body
    if (!name || floor === undefined || x === undefined || y === undefined || !radius || maxSpeed === undefined) {
      res.status(400).json(errorResponse('Missing required fields: name, floor, x, y, radius, maxSpeed', 400))
      return
    }
    const zone = simulation.addSpeedZone({ name, floor, x, y, radius, maxSpeed, reason: reason || '' })
    logger.info(`Speed zone added: ${zone.name}`)
    res.status(201).json(successResponse(zone, 'Speed zone added successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to add speed zone', { error: message })
    res.status(500).json(errorResponse('Failed to add speed zone', 500))
  }
}

/**
 * DELETE /speed-zones/:id - Remove a speed zone
 */
export const removeSpeedZone = (req: Request, res: Response): void => {
  try {
    const { id } = req.params
    const removed = simulation.removeSpeedZone(id)
    if (!removed) {
      res.status(404).json(errorResponse(`Speed zone with id '${id}' not found`, 404))
      return
    }
    res.json(successResponse(null, 'Speed zone removed successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to remove speed zone', { error: message })
    res.status(500).json(errorResponse('Failed to remove speed zone', 500))
  }
}
