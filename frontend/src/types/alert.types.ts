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

export interface AlertFilter {
  severity?: AlertSeverity
  robotId?: string
  acknowledged?: boolean
}
