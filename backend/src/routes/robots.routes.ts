import { Router } from 'express'
import {
  getAllRobots,
  getRobotById,
  updateRobot,
  sendCommand,
  sendToCharge,
  emergencyStop,
  getRobotETAs,
  getMaintenanceSchedule,
  performMaintenance,
  getChargingSchedule,
  requestCharge,
  getRouteOptions,
  calculateRoute,
  getBatteryPredictions,
  getRestrictedZones,
  addRestrictedZone,
  removeRestrictedZone,
  toggleRestrictedZone,
  getSpeedZones,
  addSpeedZone,
  removeSpeedZone,
} from '../controllers/robots.controller'

const router = Router()

// GET    /              → list all robots
router.get('/', getAllRobots)

// GET    /etas          → predictive ETAs for active robots
router.get('/etas', getRobotETAs)

// GET    /maintenance   → maintenance schedule (MUST be before /:id wildcard)
router.get('/maintenance', getMaintenanceSchedule)

// GET    /charging-schedule → smart charging schedule (MUST be before /:id wildcard)
router.get('/charging-schedule', getChargingSchedule)

// GET    /battery-predictions → battery life predictions (MUST be before /:id wildcard)
router.get('/battery-predictions', getBatteryPredictions)

// POST   /calculate-route → calculate routes between locations (MUST be before /:id wildcard)
router.post('/calculate-route', calculateRoute)

// Geofencing / Restricted Zones (MUST be before /:id wildcard)
router.get('/zones', getRestrictedZones)
router.post('/zones', addRestrictedZone)
router.delete('/zones/:id', removeRestrictedZone)
router.patch('/zones/:id/toggle', toggleRestrictedZone)

// Speed Limit Zones (MUST be before /:id wildcard)
router.get('/speed-zones', getSpeedZones)
router.post('/speed-zones', addSpeedZone)
router.delete('/speed-zones/:id', removeSpeedZone)

// GET    /:id           → get single robot by id
router.get('/:id', getRobotById)

// GET    /:id/routes    → route options for a robot's active task
router.get('/:id/routes', getRouteOptions)

// PUT    /:id           → update robot (manual override)
router.put('/:id', updateRobot)

// POST   /:id/command   → unified command endpoint
router.post('/:id/command', sendCommand)

// POST   /:id/charge    → send robot to charging station
router.post('/:id/charge', sendToCharge)

// POST   /:id/maintenance → perform maintenance on a robot
router.post('/:id/maintenance', performMaintenance)

// POST   /:id/request-charge → queue a robot for smart charging
router.post('/:id/request-charge', requestCharge)

// POST   /:id/stop      → emergency stop a robot
router.post('/:id/stop', emergencyStop)

export default router
