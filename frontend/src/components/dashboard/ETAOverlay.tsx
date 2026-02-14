import { useState, useEffect, useCallback } from 'react'
import { Timer, MapPin, Bot } from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'

// ── Types ─────────────────────────────────────────────────────────────────

interface RobotETA {
  robotId: string
  robotName: string
  taskId: string
  etaSeconds: number
  distanceRemaining: number
  progress: number
  destination: string
}

// ── Helpers ───────────────────────────────────────────────────────────────

function formatETA(seconds: number): string {
  if (seconds <= 0) return 'Arriving'
  if (seconds < 60) return `${seconds}s`
  const min = Math.floor(seconds / 60)
  const sec = seconds % 60
  return `${min}m ${sec}s`
}

function getETAColor(seconds: number): string {
  if (seconds < 10) return 'text-green-400'
  if (seconds < 30) return 'text-green-400'
  if (seconds <= 60) return 'text-yellow-400'
  return 'text-blue-400'
}

function getProgressColor(seconds: number): string {
  if (seconds < 30) return 'bg-green-500'
  if (seconds <= 60) return 'bg-yellow-500'
  return 'bg-blue-500'
}

// ── ETA Row ──────────────────────────────────────────────────────────────

function ETARow({ eta }: { eta: RobotETA }) {
  const etaColor = getETAColor(eta.etaSeconds)
  const progressColor = getProgressColor(eta.etaSeconds)
  const isPulsing = eta.etaSeconds < 10

  return (
    <div className="flex items-center gap-2.5 px-3 py-2 rounded-md hover:bg-secondary/30 transition-all duration-200">
      {/* Robot icon */}
      <div className="shrink-0 h-7 w-7 rounded-md bg-primary/10 border border-primary/20 flex items-center justify-center">
        <Bot className="h-3.5 w-3.5 text-primary" />
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between mb-0.5">
          <p className="text-xs font-medium text-foreground truncate">
            {eta.robotName}
          </p>
          <span
            className={cn(
              'text-xs font-bold font-mono tabular-nums transition-all duration-300',
              etaColor,
              isPulsing && 'animate-live-pulse'
            )}
          >
            {formatETA(eta.etaSeconds)}
          </span>
        </div>

        <div className="flex items-center gap-1 mb-1.5">
          <MapPin className="h-2.5 w-2.5 text-muted-foreground/60 shrink-0" />
          <p className="text-[10px] text-muted-foreground truncate">
            {eta.destination}
          </p>
        </div>

        {/* Progress bar */}
        <div className="h-1 rounded-full bg-secondary overflow-hidden">
          <div
            className={cn(
              'h-full rounded-full transition-all duration-700',
              progressColor
            )}
            style={{ width: `${Math.min(eta.progress, 100)}%` }}
          />
        </div>
      </div>
    </div>
  )
}

// ── Main Component ───────────────────────────────────────────────────────

export default function ETAOverlay() {
  const [etas, setEtas] = useState<RobotETA[]>([])

  const fetchETAs = useCallback(() => {
    api
      .get('/robots/etas')
      .then((res) => {
        const data = res.data?.data ?? res.data
        if (Array.isArray(data)) {
          setEtas(data)
        }
      })
      .catch(() => {})
  }, [])

  // Fetch on mount + every 5s
  useEffect(() => {
    fetchETAs()
    const interval = setInterval(fetchETAs, 5000)
    return () => clearInterval(interval)
  }, [fetchETAs])

  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden card-hover-lift hover:border-primary/30 transition-all duration-300">
      {/* Header */}
      <div className="px-4 py-3 border-b border-border flex items-center gap-2.5">
        <div className="h-8 w-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center">
          <Timer className="h-4 w-4 text-primary" />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            Predictive ETA
          </h3>
          <p className="text-[10px] text-muted-foreground">
            Active delivery countdowns
          </p>
        </div>
        {etas.length > 0 && (
          <span className="ml-auto flex items-center justify-center h-5 min-w-[20px] px-1.5 rounded-full bg-primary/15 text-primary text-[10px] font-bold">
            {etas.length}
          </span>
        )}
      </div>

      {/* ETA List */}
      <div className="p-1.5">
        {etas.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-6 text-center">
            <Timer className="h-6 w-6 text-muted-foreground/30 mb-2" />
            <p className="text-[11px] text-muted-foreground">
              No active deliveries
            </p>
          </div>
        ) : (
          <div className="space-y-0.5">
            {etas.map((eta) => (
              <ETARow key={eta.robotId} eta={eta} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
