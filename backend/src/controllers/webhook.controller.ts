import { Request, Response } from 'express'
import { webhookService, VALID_WEBHOOK_EVENTS } from '../services/webhook.service'
import { successResponse, errorResponse } from '../utils/responses'
import { logger } from '../config/logger'

/**
 * GET / - Retrieve all webhooks
 */
export const getWebhooks = (_req: Request, res: Response): void => {
  try {
    const webhooks = webhookService.getWebhooks()
    res.json(successResponse(webhooks, 'Webhooks retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch webhooks', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve webhooks', 500))
  }
}

/**
 * POST / - Create a new webhook
 */
export const createWebhook = (req: Request, res: Response): void => {
  try {
    const { name, url, events } = req.body

    if (!name || typeof name !== 'string') {
      res.status(400).json(errorResponse('Webhook name is required', 400))
      return
    }

    if (!url || typeof url !== 'string') {
      res.status(400).json(errorResponse('Webhook URL is required', 400))
      return
    }

    if (!events || !Array.isArray(events) || events.length === 0) {
      res.status(400).json(errorResponse('At least one event is required', 400))
      return
    }

    const validEvents = events.filter((e: unknown) => typeof e === 'string' && VALID_WEBHOOK_EVENTS.includes(e))
    if (validEvents.length === 0) {
      res.status(400).json(
        errorResponse(`No valid events provided. Valid events: ${VALID_WEBHOOK_EVENTS.join(', ')}`, 400)
      )
      return
    }

    const webhook = webhookService.addWebhook({ name: name.trim(), url: url.trim(), events: validEvents })
    logger.info(`Webhook created: ${webhook.name}`)
    res.status(201).json(successResponse(webhook, 'Webhook created successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to create webhook', { error: message })
    res.status(500).json(errorResponse('Failed to create webhook', 500))
  }
}

/**
 * DELETE /:id - Remove a webhook
 */
export const deleteWebhook = (req: Request, res: Response): void => {
  try {
    const { id } = req.params

    const removed = webhookService.removeWebhook(id)
    if (!removed) {
      res.status(404).json(errorResponse(`Webhook with id '${id}' not found`, 404))
      return
    }

    logger.info(`Webhook deleted: ${id}`)
    res.json(successResponse(null, 'Webhook deleted successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to delete webhook', { error: message })
    res.status(500).json(errorResponse('Failed to delete webhook', 500))
  }
}

/**
 * PATCH /:id/toggle - Toggle a webhook enabled/disabled
 */
export const toggleWebhook = (req: Request, res: Response): void => {
  try {
    const { id } = req.params

    const webhook = webhookService.toggleWebhook(id)
    if (!webhook) {
      res.status(404).json(errorResponse(`Webhook with id '${id}' not found`, 404))
      return
    }

    logger.info(`Webhook toggled: ${webhook.name} -> ${webhook.enabled ? 'enabled' : 'disabled'}`)
    res.json(successResponse(webhook, `Webhook ${webhook.enabled ? 'enabled' : 'disabled'} successfully`))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to toggle webhook', { error: message })
    res.status(500).json(errorResponse('Failed to toggle webhook', 500))
  }
}

/**
 * GET /log - Retrieve webhook trigger log
 */
export const getWebhookLog = (_req: Request, res: Response): void => {
  try {
    const log = webhookService.getWebhookLog()
    res.json(successResponse(log, 'Webhook log retrieved successfully'))
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    logger.error('Failed to fetch webhook log', { error: message })
    res.status(500).json(errorResponse('Failed to retrieve webhook log', 500))
  }
}
