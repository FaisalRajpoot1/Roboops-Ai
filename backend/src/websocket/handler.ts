import { Server as HttpServer } from 'http'
import { Server } from 'socket.io'
import { logger } from '../config/logger'
import { WS_EVENTS } from './events'

let io: Server

export function initWebSocket(httpServer: HttpServer): Server {
  io = new Server(httpServer, {
    cors: {
      origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
      methods: ['GET', 'POST'],
    },
    transports: ['websocket', 'polling'],
    pingInterval: 25000,
    pingTimeout: 20000,
  })

  io.on('connection', (socket) => {
    logger.info(`Client connected: ${socket.id}`)

    // Auto-join fleet room for real-time updates
    socket.join('fleet')
    logger.info(`${socket.id} joined fleet room`)

    socket.on('join:fleet', () => {
      socket.join('fleet')
    })

    socket.on('join:robot', (robotId: string) => {
      socket.join(`robot:${robotId}`)
      logger.info(`${socket.id} joined robot:${robotId} room`)
    })

    socket.on('leave:robot', (robotId: string) => {
      socket.leave(`robot:${robotId}`)
    })

    socket.on('disconnect', () => {
      logger.info(`Client disconnected: ${socket.id}`)
    })
  })

  return io
}

export function getIO(): Server {
  if (!io) throw new Error('Socket.io not initialized')
  return io
}

/**
 * Broadcast robot update to all fleet room clients
 */
export function broadcastRobotUpdate(robot: unknown): void {
  if (!io) return
  io.to('fleet').emit(WS_EVENTS.ROBOT_UPDATE, robot)
}

/**
 * Broadcast robot position to fleet and robot-specific room
 */
export function broadcastRobotPosition(robotId: string, position: unknown): void {
  if (!io) return
  io.to('fleet').emit(WS_EVENTS.ROBOT_POSITION, { robotId, position })
  io.to(`robot:${robotId}`).emit(WS_EVENTS.ROBOT_POSITION, { robotId, position })
}

/**
 * Broadcast task update to fleet room
 */
export function broadcastTaskUpdate(task: unknown): void {
  if (!io) return
  io.to('fleet').emit(WS_EVENTS.TASK_UPDATE, task)
}

/**
 * Broadcast new task created
 */
export function broadcastTaskCreated(task: unknown): void {
  if (!io) return
  io.to('fleet').emit(WS_EVENTS.TASK_CREATED, task)
}

/**
 * Broadcast new alert to fleet room
 */
export function broadcastAlert(alert: unknown): void {
  if (!io) return
  io.to('fleet').emit(WS_EVENTS.ALERT_NEW, alert)
}

/**
 * Broadcast fleet-wide status update (all robots + summary metrics)
 */
export function broadcastFleetStatus(data: unknown): void {
  if (!io) return
  io.to('fleet').emit(WS_EVENTS.FLEET_STATUS, data)
}

/**
 * Broadcast metrics update
 */
export function broadcastMetrics(metrics: unknown): void {
  if (!io) return
  io.to('fleet').emit(WS_EVENTS.METRICS_UPDATE, metrics)
}

/**
 * Broadcast emergency mode update (activated / deactivated)
 */
export function broadcastEmergency(data: unknown): void {
  if (!io) return
  io.to('fleet').emit('emergency:update', data)
}

/**
 * Broadcast anomaly detected event
 */
export function broadcastAnomaly(data: unknown): void {
  if (!io) return
  io.to('fleet').emit(WS_EVENTS.ANOMALY_DETECTED, data)
}

/**
 * Broadcast coordination decision to fleet room
 */
export function broadcastCoordinationDecision(data: unknown): void {
  if (!io) return
  io.to('fleet').emit(WS_EVENTS.COORDINATION_DECISION, data)
}

/**
 * Broadcast inter-robot message to fleet room
 */
export function broadcastRobotMessage(data: unknown): void {
  if (!io) return
  io.to('fleet').emit(WS_EVENTS.ROBOT_MESSAGE, data)
}

/**
 * Broadcast geofence violation to fleet room
 */
export function broadcastGeofenceViolation(data: unknown): void {
  if (!io) return
  io.to('fleet').emit(WS_EVENTS.GEOFENCE_VIOLATION, data)
}
