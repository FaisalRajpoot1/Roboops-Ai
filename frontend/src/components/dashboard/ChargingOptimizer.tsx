import { useState, useEffect, useCallback } from 'react'
import {
  BatteryCharging,
  Battery,
  BatteryLow,
  BatteryWarning,
  BatteryFull,
  Zap,
  Clock,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'

// ── Types ─────────────────────────────────────────────────────────────────

interface ChargingRobot {
  robotId: string
  robotName: string
  battery: number
  status: string
}

interface QueuedRobot {
  robotId: string
  robotName: string
  battery: number
  position: number
}

interface ScheduleEntry {
  robotId: string
  robotName: string
  battery: number
  recommendedChargeAt: string
  priority: string
  reason: string
}

interface ChargingSchedule {
  currentlyCharging: ChargingRobot[]
  queue: QueuedRobot[]
  recommendations: Array<{
    robotId: string
    robotName: string
    battery: number
    status: string
    recommendation: string
  }>
  optimalSchedule: ScheduleEntry[]
}

// ── Helpers ───────────────────────────────────────────────────────────────

function getBatteryColor(battery: number): string {
  if (battery > 60) return 'text-green-400'
  if (battery >= 25) return 'text-yellow-400'
  return 'text-red-400'
}

function getBatteryBg(battery: number): string {
  if (battery > 60) return 'bg-green-500'
  if (battery >= 25) return 'bg-yellow-500'
  return 'bg-red-500'
}

function getBatteryIcon(battery: number) {
  if (battery > 60) return BatteryFull
  if (battery >= 25) return BatteryWarning
  return BatteryLow
}

function getPriorityBadge(priority: string): { bg: string; text: string } {
  switch (priority) {
    case 'critical': return { bg: 'bg-red-500/15 border-red-500/20', text: 'text-red-400' }
    case 'high': return { bg: 'bg-orange-500/15 border-orange-500/20', text: 'text-orange-400' }
    case 'medium': return { bg: 'bg-yellow-500/15 border-yellow-500/20', text: 'text-yellow-400' }
    case 'active': return { bg: 'bg-blue-500/15 border-blue-500/20', text: 'text-blue-400' }
    default: return { bg: 'bg-green-500/15 border-green-500/20', text: 'text-green-400' }
  }
}

// ── Main Component ───────────────────────────────────────────────────────

export default function ChargingOptimizer() {
  const [schedule, setSchedule] = useState<ChargingSchedule | null>(null)
  const [collapsed, setCollapsed] = useState(false)
  const [requesting, setRequesting] = useState<string | null>(null)

  const fetchSchedule = useCallback(() => {
    api
      .get('/robots/charging-schedule')
      .then((res) => {
        const data = res.data?.data ?? res.data
        if (data) setSchedule(data)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    fetchSchedule()
    const interval = setInterval(fetchSchedule, 10000)
    return () => clearInterval(interval)
  }, [fetchSchedule])

  const handleRequestCharge = async (robotId: string) => {
    setRequesting(robotId)
    try {
      await api.post(`/robots/${robotId}/request-charge`)
      fetchSchedule()
    } catch {
      // silently fail
    } finally {
      setRequesting(null)
    }
  }

  const chargingCount = schedule?.currentlyCharging.length ?? 0
  const maxSlots = 2

  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden card-hover-lift hover:border-cyan-500/20 transition-all duration-300">
      {/* Header */}
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="w-full px-4 py-3 border-b border-border flex items-center justify-between hover:bg-secondary/20 transition-colors"
      >
        <div className="flex items-center gap-2.5">
          <div className="relative">
            <div className="h-8 w-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center">
              <BatteryCharging className="h-4 w-4 text-cyan-400" />
            </div>
            {chargingCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-cyan-500 animate-live-pulse" />
            )}
          </div>
          <div className="text-left">
            <h3 className="text-sm font-semibold text-foreground">
              Smart Charging
            </h3>
            <p className="text-[10px] text-muted-foreground">
              AI-optimized charging schedule
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Charging slots indicator */}
          <span
            className={cn(
              'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border',
              chargingCount >= maxSlots
                ? 'bg-orange-500/15 text-orange-400 border-orange-500/20'
                : 'bg-green-500/15 text-green-400 border-green-500/20'
            )}
          >
            <Zap className="h-2.5 w-2.5" />
            {chargingCount}/{maxSlots} Bays
          </span>
          {collapsed ? (
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          ) : (
            <ChevronUp className="h-4 w-4 text-muted-foreground" />
          )}
        </div>
      </button>

      {/* Content */}
      {!collapsed && schedule && (
        <div className="p-3 space-y-3">
          {/* Currently Charging */}
          {schedule.currentlyCharging.length > 0 && (
            <div>
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                Currently Charging
              </p>
              <div className="space-y-1.5">
                {schedule.currentlyCharging.map((robot) => (
                  <div
                    key={robot.robotId}
                    className="flex items-center gap-2.5 rounded-md border border-cyan-500/20 bg-cyan-500/5 p-2"
                  >
                    <BatteryCharging className="h-4 w-4 text-cyan-400 animate-pulse shrink-0" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-semibold text-foreground truncate">
                          {robot.robotName}
                        </span>
                        <span className={cn('text-xs font-mono font-bold tabular-nums', getBatteryColor(robot.battery))}>
                          {Math.round(robot.battery)}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-secondary overflow-hidden">
                        <div
                          className="h-full rounded-full bg-cyan-500 transition-all duration-1000"
                          style={{ width: `${robot.battery}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Queue */}
          {schedule.queue.length > 0 && (
            <div>
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
                Waiting in Queue
              </p>
              <div className="space-y-1">
                {schedule.queue.map((robot) => {
                  const BatIcon = getBatteryIcon(robot.battery)
                  return (
                    <div
                      key={robot.robotId}
                      className="flex items-center gap-2 rounded-md border border-border bg-card/50 p-2"
                    >
                      <span className="flex items-center justify-center h-5 w-5 rounded-full bg-secondary text-[10px] font-bold text-muted-foreground shrink-0">
                        {robot.position}
                      </span>
                      <BatIcon className={cn('h-3.5 w-3.5 shrink-0', getBatteryColor(robot.battery))} />
                      <span className="text-xs text-foreground truncate flex-1">{robot.robotName}</span>
                      <span className={cn('text-[10px] font-mono font-bold tabular-nums', getBatteryColor(robot.battery))}>
                        {Math.round(robot.battery)}%
                      </span>
                      <Clock className="h-3 w-3 text-muted-foreground/50" />
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Optimal Schedule Table */}
          <div>
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5">
              Schedule Recommendations
            </p>
            <div className="space-y-1">
              {schedule.optimalSchedule.map((entry) => {
                const badge = getPriorityBadge(entry.priority)
                const BatIcon = getBatteryIcon(entry.battery)
                const isCharging = entry.priority === 'active'
                return (
                  <div
                    key={entry.robotId}
                    className="rounded-md border border-border bg-card/50 p-2"
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <BatIcon className={cn('h-3.5 w-3.5 shrink-0', getBatteryColor(entry.battery))} />
                      <span className="text-xs font-semibold text-foreground truncate flex-1">
                        {entry.robotName}
                      </span>
                      <span
                        className={cn(
                          'inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wider border',
                          badge.bg, badge.text
                        )}
                      >
                        {entry.priority}
                      </span>
                      <span className={cn('text-[10px] font-mono font-bold tabular-nums', getBatteryColor(entry.battery))}>
                        {Math.round(entry.battery)}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <p className="text-[10px] text-muted-foreground leading-relaxed truncate flex-1">
                        {entry.reason}
                      </p>
                      {!isCharging && (
                        <button
                          onClick={() => handleRequestCharge(entry.robotId)}
                          disabled={requesting === entry.robotId}
                          className={cn(
                            'shrink-0 ml-2 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-semibold transition-all',
                            'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 hover:bg-cyan-500/20',
                            requesting === entry.robotId && 'opacity-50 cursor-not-allowed'
                          )}
                        >
                          <Battery className="h-2.5 w-2.5" />
                          {requesting === entry.robotId ? 'Queuing...' : 'Charge'}
                        </button>
                      )}
                    </div>
                    <p className="text-[9px] text-muted-foreground/60 font-mono mt-0.5">
                      {entry.recommendedChargeAt}
                    </p>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Empty state */}
          {schedule.currentlyCharging.length === 0 && schedule.queue.length === 0 && schedule.optimalSchedule.length === 0 && (
            <div className="flex flex-col items-center justify-center py-6 text-center">
              <BatteryFull className="h-8 w-8 text-green-400 mb-2" />
              <p className="text-xs text-muted-foreground">All robots charged</p>
              <p className="text-[10px] text-muted-foreground/60 mt-0.5">No charging needed</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
