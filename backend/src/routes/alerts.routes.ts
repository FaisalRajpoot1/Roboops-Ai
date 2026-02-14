import { Router } from 'express'
import { getAllAlerts, getAlertStats, acknowledgeAll, acknowledgeAlert, getCustomRules, saveCustomRules } from '../controllers/alerts.controller'

const router = Router()

// GET /api/alerts/ - Retrieve all alerts (supports ?severity, ?acknowledged, ?search, ?page, ?limit)
router.get('/', getAllAlerts)

// GET /api/alerts/stats - Get alert statistics
router.get('/stats', getAlertStats)

// GET /api/alerts/rules - Get custom alert rules
router.get('/rules', getCustomRules)

// POST /api/alerts/rules - Save custom alert rules
router.post('/rules', saveCustomRules)

// POST /api/alerts/acknowledge-all - Acknowledge all unacknowledged alerts
router.post('/acknowledge-all', acknowledgeAll)

// PUT /api/alerts/acknowledge-all - Acknowledge all (alias for PUT semantics)
router.put('/acknowledge-all', acknowledgeAll)

// POST /api/alerts/:id/acknowledge - Acknowledge a single alert
router.post('/:id/acknowledge', acknowledgeAlert)

export default router
