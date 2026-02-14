import { Router } from 'express'
import { getWebhooks, createWebhook, deleteWebhook, toggleWebhook, getWebhookLog } from '../controllers/webhook.controller'

const router = Router()

// GET /api/webhooks/ - Retrieve all webhooks
router.get('/', getWebhooks)

// POST /api/webhooks/ - Create a new webhook
router.post('/', createWebhook)

// GET /api/webhooks/log - Retrieve webhook trigger log
router.get('/log', getWebhookLog)

// DELETE /api/webhooks/:id - Delete a webhook
router.delete('/:id', deleteWebhook)

// PATCH /api/webhooks/:id/toggle - Toggle a webhook enabled/disabled
router.patch('/:id/toggle', toggleWebhook)

export default router
