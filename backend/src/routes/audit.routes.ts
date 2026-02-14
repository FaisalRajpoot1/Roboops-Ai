import { Router } from 'express'
import { getAuditLog, getAuditStats } from '../controllers/audit.controller'

const router = Router()

// GET /api/audit/ - Retrieve audit log (supports ?category, ?limit, ?offset, ?userId, ?dateFrom, ?dateTo)
router.get('/', getAuditLog)

// GET /api/audit/stats - Get audit statistics
router.get('/stats', getAuditStats)

export default router
