import { Router } from 'express'
import {
  pauseSimulation,
  resumeSimulation,
  setSimulationSpeed,
  resetSimulation,
  triggerFailure,
  getSimulationStatus,
} from '../controllers/simulation.controller'

const router = Router()

// POST  /pause            → pause the simulation loop
router.post('/pause', pauseSimulation)

// POST  /resume           → resume the simulation loop
router.post('/resume', resumeSimulation)

// POST  /speed            → set speed multiplier (body: {speed: 1|2|5|10})
router.post('/speed', setSimulationSpeed)

// POST  /reset            → reset all robots to starting positions/battery
router.post('/reset', resetSimulation)

// POST  /trigger-failure  → inject a failure into a random robot
router.post('/trigger-failure', triggerFailure)

// GET   /status           → get current sim status
router.get('/status', getSimulationStatus)

export default router
