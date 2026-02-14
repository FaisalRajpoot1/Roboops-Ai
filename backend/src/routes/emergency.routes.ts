import { Router } from 'express'
import { activateEmergency, deactivateEmergency, getEmergencyStatus } from '../controllers/emergency.controller'

const router = Router()

router.post('/activate', activateEmergency)
router.post('/deactivate', deactivateEmergency)
router.get('/status', getEmergencyStatus)

export default router
