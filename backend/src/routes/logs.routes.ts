import { Router } from 'express'
import { getLogs, getLogStats } from '../controllers/logs.controller'

const router = Router()

// GET /api/logs/ - Retrieve logs (supports ?level, ?robotId, ?taskId, ?search, ?limit, ?offset)
router.get('/', getLogs)

// GET /api/logs/stats - Get log statistics (count per level)
router.get('/stats', getLogStats)

export default router
