import type { Robot } from './robot.types'
import type { Task } from './task.types'
import type { Alert } from './api.types'

export interface LogEntry {
  id: string
  timestamp: string
  level: 'ERROR' | 'WARN' | 'INFO' | 'DEBUG'
  source: string
  robotId: string | null
  taskId: string | null
  message: string
  metadata?: Record<string, unknown>
}

export interface SimulationState {
  robots: Robot[]
  tasks: Task[]
  alerts: Alert[]
  logs: LogEntry[]
  isRunning: boolean
  tickCount: number
  startedAt: string
}

export interface KPIData {
  deliveriesToday: number
  deliveriesTodayChange: number
  avgDeliveryTime: number
  avgDeliveryTimeChange: number
  successRate: number
  successRateChange: number
  costSavings: number
  costSavingsChange: number
  fleetUtilization: number
  fleetUtilizationChange: number
  peakHour: string
}

export interface ChartData {
  completionRate: { time: string; value: number }[]
  avgDeliveryTime: { hour: string; value: number }[]
  robotUtilization: {
    time: string
    active: number
    idle: number
    charging: number
    offline: number
  }[]
  taskDistribution: { name: string; value: number; color: string }[]
}

export type SimulationCallback = (event: string, data: unknown) => void
