import 'reflect-metadata'
import { createServer } from 'http'
import { app } from './app'
import { initWebSocket } from './websocket/handler'
import {
  broadcastRobotUpdate,
  broadcastTaskUpdate,
  broadcastTaskCreated,
  broadcastAlert,
  broadcastFleetStatus,
  broadcastEmergency,
  broadcastAnomaly,
  broadcastCoordinationDecision,
  broadcastRobotMessage,
  broadcastGeofenceViolation,
} from './websocket/handler'
import { simulation } from './services/simulation.service'
import { logger } from './config/logger'
import { environment } from './config/environment'

const httpServer = createServer(app)

// Initialize WebSocket
initWebSocket(httpServer)

// Register simulation event listeners for WebSocket broadcasting
simulation.onUpdate((event: string, data: unknown) => {
  switch (event) {
    case 'robot:update':
      broadcastRobotUpdate(data)
      break
    case 'task:update':
      broadcastTaskUpdate(data)
      break
    case 'task:created':
      broadcastTaskCreated(data)
      break
    case 'alert:new':
      broadcastAlert(data)
      break
    case 'fleet:status':
      broadcastFleetStatus(data)
      break
    case 'task:escalated':
      broadcastTaskUpdate(data)
      break
    case 'emergency:activated':
      broadcastEmergency(data)
      break
    case 'emergency:deactivated':
      broadcastEmergency(data)
      break
    case 'anomaly:detected':
      broadcastAnomaly(data)
      break
    case 'coordination:decision':
      broadcastCoordinationDecision(data)
      break
    case 'robot:message':
      broadcastRobotMessage(data)
      break
    case 'geofence:violation':
      broadcastGeofenceViolation(data)
      break
  }
})

// Start the server
httpServer.listen(environment.port, () => {
  logger.info(`RoboOps AI Backend running on port ${environment.port}`)
  logger.info(`Environment: ${environment.nodeEnv}`)

  // Start the simulation engine
  simulation.start()
  logger.info('Simulation engine started — fleet is live')
})

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received — shutting down gracefully')
  simulation.stop()
  httpServer.close(() => {
    logger.info('Server closed')
    process.exit(0)
  })
})

process.on('SIGINT', () => {
  logger.info('SIGINT received — shutting down')
  simulation.stop()
  httpServer.close(() => {
    process.exit(0)
  })
})
