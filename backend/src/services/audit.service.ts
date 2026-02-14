import { logger } from '../config/logger'

// ── Types ────────────────────────────────────────────────────────────────

export type AuditCategory = 'auth' | 'task' | 'robot' | 'emergency' | 'system' | 'settings'

export type AuditAction =
  | 'login'
  | 'logout'
  | 'register'
  | 'task_created'
  | 'task_assigned'
  | 'task_completed'
  | 'task_cancelled'
  | 'robot_command'
  | 'emergency_activated'
  | 'emergency_deactivated'
  | 'settings_changed'
  | 'export_generated'
  | 'webhook_created'
  | 'webhook_deleted'
  | 'webhook_toggled'

export interface AuditEntry {
  id: string
  timestamp: string
  userId: string
  userName: string
  userRole: string
  action: AuditAction
  category: AuditCategory
  details: string
  resourceType: string
  resourceId: string
  ipAddress: string
}

export interface AuditLogInput {
  userId?: string
  userName?: string
  userRole?: string
  action: AuditAction
  category: AuditCategory
  details: string
  resourceType?: string
  resourceId?: string
  ipAddress?: string
}

export interface AuditFilters {
  category?: AuditCategory
  userId?: string
  dateFrom?: string
  dateTo?: string
  limit?: number
  offset?: number
}

// ── Singleton ────────────────────────────────────────────────────────────

class AuditService {
  private static instance: AuditService
  private auditLog: AuditEntry[] = []
  private readonly MAX_ENTRIES = 500

  private constructor() {
    // Seed a few initial entries
    this.log({ action: 'login', category: 'system', details: 'Audit service initialized', userName: 'System', userRole: 'system' })
  }

  static getInstance(): AuditService {
    if (!AuditService.instance) {
      AuditService.instance = new AuditService()
    }
    return AuditService.instance
  }

  log(entry: AuditLogInput): AuditEntry {
    const auditEntry: AuditEntry = {
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      timestamp: new Date().toISOString(),
      userId: entry.userId || 'system',
      userName: entry.userName || 'System',
      userRole: entry.userRole || 'system',
      action: entry.action,
      category: entry.category,
      details: entry.details,
      resourceType: entry.resourceType || '',
      resourceId: entry.resourceId || '',
      ipAddress: entry.ipAddress || '127.0.0.1',
    }

    // Ring buffer: remove oldest if at capacity
    if (this.auditLog.length >= this.MAX_ENTRIES) {
      this.auditLog.shift()
    }

    this.auditLog.push(auditEntry)
    logger.debug(`Audit: [${auditEntry.category}] ${auditEntry.action} by ${auditEntry.userName}`)

    return auditEntry
  }

  getAuditLog(filters?: AuditFilters): { entries: AuditEntry[]; total: number } {
    let entries = [...this.auditLog].reverse() // newest first

    if (filters?.category) {
      entries = entries.filter((e) => e.category === filters.category)
    }

    if (filters?.userId) {
      entries = entries.filter((e) => e.userId === filters.userId)
    }

    if (filters?.dateFrom) {
      const from = new Date(filters.dateFrom).getTime()
      entries = entries.filter((e) => new Date(e.timestamp).getTime() >= from)
    }

    if (filters?.dateTo) {
      const to = new Date(filters.dateTo).getTime()
      entries = entries.filter((e) => new Date(e.timestamp).getTime() <= to)
    }

    const total = entries.length
    const offset = filters?.offset || 0
    const limit = filters?.limit || 50

    entries = entries.slice(offset, offset + limit)

    return { entries, total }
  }

  getAuditStats(): {
    totalEntries: number
    byCategory: Record<string, number>
    mostActiveUsers: Array<{ userName: string; count: number }>
    recentActivity: AuditEntry[]
  } {
    const byCategory: Record<string, number> = {}
    const userCounts: Record<string, { userName: string; count: number }> = {}

    for (const entry of this.auditLog) {
      byCategory[entry.category] = (byCategory[entry.category] || 0) + 1

      if (entry.userId !== 'system') {
        if (!userCounts[entry.userId]) {
          userCounts[entry.userId] = { userName: entry.userName, count: 0 }
        }
        userCounts[entry.userId].count++
      }
    }

    const mostActiveUsers = Object.values(userCounts)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5)

    const recentActivity = [...this.auditLog].reverse().slice(0, 10)

    return {
      totalEntries: this.auditLog.length,
      byCategory,
      mostActiveUsers,
      recentActivity,
    }
  }
}

export const auditService = AuditService.getInstance()
