import type { Request } from 'express'

export interface ApiResponse<T = unknown> {
  success: boolean
  message: string
  data: T
}

export interface PaginatedResponse<T = unknown> {
  success: boolean
  message: string
  data: T[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string
    email: string
    role: 'admin' | 'operator' | 'viewer'
  }
}

export type AlertSeverity = 'critical' | 'warning' | 'info'

export interface Alert {
  id: string
  severity: AlertSeverity
  message: string
  robotId: string | null
  robotName: string | null
  taskId: string | null
  source: string
  acknowledged: boolean
  timestamp: string
  details: string | null
}
