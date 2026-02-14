import { Router } from 'express'
import healthRoutes from './health.routes'
import robotsRoutes from './robots.routes'
import tasksRoutes from './tasks.routes'
import analyticsRoutes from './analytics.routes'
import aiRoutes from './ai.routes'
import logsRoutes from './logs.routes'
import alertsRoutes from './alerts.routes'
import authRoutes from './auth.routes'
import simulationRoutes from './simulation.routes'
import emergencyRoutes from './emergency.routes'
import auditRoutes from './audit.routes'
import webhookRoutes from './webhook.routes'
import notesRoutes from './notes.routes'

const router = Router()

router.use('/health', healthRoutes)
router.use('/robots', robotsRoutes)
router.use('/tasks', tasksRoutes)
router.use('/analytics', analyticsRoutes)
router.use('/ai', aiRoutes)
router.use('/logs', logsRoutes)
router.use('/alerts', alertsRoutes)
router.use('/auth', authRoutes)
router.use('/simulation', simulationRoutes)
router.use('/emergency', emergencyRoutes)
router.use('/audit', auditRoutes)
router.use('/webhooks', webhookRoutes)
router.use('/notes', notesRoutes)

export default router
