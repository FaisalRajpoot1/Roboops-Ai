import { logger } from '../config/logger'

// ── Types ────────────────────────────────────────────────────────────────

export interface Webhook {
  id: string
  name: string
  url: string
  events: string[]
  enabled: boolean
  createdAt: string
  lastTriggered: string | null
  triggerCount: number
}

export interface WebhookLogEntry {
  webhookName: string
  event: string
  timestamp: string
  status: 'success' | 'simulated'
  responseTime: number
}

export interface CreateWebhookInput {
  name: string
  url: string
  events: string[]
}

// ── Valid events ─────────────────────────────────────────────────────────

export const VALID_WEBHOOK_EVENTS = [
  'critical_alert',
  'emergency_activated',
  'task_failed',
  'robot_offline',
  'sla_breach',
]

// ── Singleton ────────────────────────────────────────────────────────────

class WebhookService {
  private static instance: WebhookService
  private webhooks: Webhook[] = []
  private triggerLog: WebhookLogEntry[] = []
  private readonly MAX_LOG_ENTRIES = 20

  private constructor() {
    // Seed with one example webhook (disabled)
    this.webhooks.push({
      id: `wh-${Date.now()}-example`,
      name: 'Slack #alerts',
      url: 'https://hooks.slack.com/example',
      events: ['critical_alert', 'emergency_activated'],
      enabled: false,
      createdAt: new Date().toISOString(),
      lastTriggered: null,
      triggerCount: 0,
    })
  }

  static getInstance(): WebhookService {
    if (!WebhookService.instance) {
      WebhookService.instance = new WebhookService()
    }
    return WebhookService.instance
  }

  getWebhooks(): Webhook[] {
    return [...this.webhooks]
  }

  addWebhook(input: CreateWebhookInput): Webhook {
    const webhook: Webhook = {
      id: `wh-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: input.name,
      url: input.url,
      events: input.events.filter((e) => VALID_WEBHOOK_EVENTS.includes(e)),
      enabled: true,
      createdAt: new Date().toISOString(),
      lastTriggered: null,
      triggerCount: 0,
    }

    this.webhooks.push(webhook)
    logger.info(`Webhook created: ${webhook.name} (${webhook.id})`)
    return webhook
  }

  removeWebhook(id: string): boolean {
    const index = this.webhooks.findIndex((w) => w.id === id)
    if (index === -1) return false

    const removed = this.webhooks.splice(index, 1)[0]
    logger.info(`Webhook removed: ${removed.name} (${removed.id})`)
    return true
  }

  toggleWebhook(id: string): Webhook | null {
    const webhook = this.webhooks.find((w) => w.id === id)
    if (!webhook) return null

    webhook.enabled = !webhook.enabled
    logger.info(`Webhook ${webhook.enabled ? 'enabled' : 'disabled'}: ${webhook.name}`)
    return webhook
  }

  triggerWebhook(event: string, payload: Record<string, unknown>): void {
    const matchingWebhooks = this.webhooks.filter(
      (w) => w.enabled && w.events.includes(event)
    )

    for (const webhook of matchingWebhooks) {
      // Simulate the webhook trigger (don't actually POST)
      const responseTime = Math.floor(Math.random() * 200) + 50 // 50-250ms simulated

      webhook.triggerCount++
      webhook.lastTriggered = new Date().toISOString()

      const logEntry: WebhookLogEntry = {
        webhookName: webhook.name,
        event,
        timestamp: new Date().toISOString(),
        status: 'simulated',
        responseTime,
      }

      // Ring buffer for log
      if (this.triggerLog.length >= this.MAX_LOG_ENTRIES) {
        this.triggerLog.shift()
      }
      this.triggerLog.push(logEntry)

      logger.debug(`Webhook simulated: ${webhook.name} -> ${event}`, { payload, responseTime })
    }
  }

  getWebhookLog(): WebhookLogEntry[] {
    return [...this.triggerLog].reverse()
  }
}

export const webhookService = WebhookService.getInstance()
