import { useState, useEffect, useCallback } from 'react'
import {
  Brain,
  Clock,
  Battery,
  AlertTriangle,
  Users,
  ChevronDown,
  ChevronUp,
  X,
  CheckCircle2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'
import { getSocket } from '@/services/websocket'

// ── Types ─────────────────────────────────────────────────────────────────

interface Anomaly {
  id: string
  type: 'slow_robot' | 'battery_drain' | 'repeated_failures' | 'idle_with_pending'
  severity: 'info' | 'warning' | 'critical'
  title: string
  description: string
  robotId: string | null
  detectedAt: string
  confidence: number
}

// ── Constants ─────────────────────────────────────────────────────────────

const TYPE_ICONS: Record<string, typeof Clock> = {
  slow_robot: Clock,
  battery_drain: Battery,
  repeated_failures: AlertTriangle,
  idle_with_pending: Users,
}

const SEVERITY_STYLES: Record<string, { badge: string; border: string }> = {
  info: {
    badge: 'bg-blue-500/15 text-blue-400 border-blue-500/20',
    border: 'border-blue-500/20',
  },
  warning: {
    badge: 'bg-orange-500/15 text-orange-400 border-orange-500/20',
    border: 'border-orange-500/20',
  },
  critical: {
    badge: 'bg-red-500/15 text-red-400 border-red-500/20',
    border: 'border-red-500/20',
  },
}

// ── Helpers ───────────────────────────────────────────────────────────────

function relativeTime(dateStr: string): string {
  const diffMs = Date.now() - new Date(dateStr).getTime()
  const diffSec = Math.floor(diffMs / 1000)
  if (diffSec < 5) return 'just now'
  if (diffSec < 60) return `${diffSec}s ago`
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  return `${Math.floor(diffHr / 24)}d ago`
}

// ── Anomaly Card ─────────────────────────────────────────────────────────

function AnomalyCard({
  anomaly,
  onDismiss,
}: {
  anomaly: Anomaly
  onDismiss: (id: string) => void
}) {
  const Icon = TYPE_ICONS[anomaly.type] || AlertTriangle
  const severity = SEVERITY_STYLES[anomaly.severity] || SEVERITY_STYLES.info
  const confidencePct = Math.round(anomaly.confidence * 100)

  return (
    <div
      className={cn(
        'relative rounded-md border bg-card/50 p-3 transition-all duration-300 hover:bg-secondary/30 animate-fade-in',
        severity.border
      )}
    >
      <div className="flex items-start gap-2.5">
        {/* Type icon */}
        <div
          className={cn(
            'shrink-0 mt-0.5 h-7 w-7 rounded-md flex items-center justify-center',
            anomaly.severity === 'critical'
              ? 'bg-red-500/10 text-red-400'
              : anomaly.severity === 'warning'
                ? 'bg-orange-500/10 text-orange-400'
                : 'bg-blue-500/10 text-blue-400'
          )}
        >
          <Icon className="h-3.5 w-3.5" />
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
            <p className="text-xs font-semibold text-foreground truncate">
              {anomaly.title}
            </p>
            <span
              className={cn(
                'shrink-0 inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wider border',
                severity.badge
              )}
            >
              {anomaly.severity}
            </span>
          </div>

          <p className="text-[11px] text-muted-foreground leading-relaxed mb-2">
            {anomaly.description}
          </p>

          {/* Confidence bar */}
          <div className="flex items-center gap-2 mb-1.5">
            <span className="text-[9px] text-muted-foreground font-medium uppercase tracking-wider">
              Confidence
            </span>
            <div className="flex-1 h-1.5 rounded-full bg-secondary overflow-hidden">
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-500',
                  confidencePct >= 80
                    ? 'bg-green-500'
                    : confidencePct >= 50
                      ? 'bg-yellow-500'
                      : 'bg-red-500'
                )}
                style={{ width: `${confidencePct}%` }}
              />
            </div>
            <span className="text-[9px] font-mono font-bold tabular-nums text-muted-foreground">
              {confidencePct}%
            </span>
          </div>

          {/* Timestamp */}
          <p className="text-[9px] text-muted-foreground/60 font-mono">
            Detected {relativeTime(anomaly.detectedAt)}
          </p>
        </div>

        {/* Dismiss button */}
        <button
          onClick={() => onDismiss(anomaly.id)}
          className="shrink-0 h-5 w-5 rounded flex items-center justify-center text-muted-foreground/40 hover:text-foreground hover:bg-secondary/60 transition-colors"
          title="Dismiss"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    </div>
  )
}

// ── Main Component ───────────────────────────────────────────────────────

export default function AnomalyDetector() {
  const [anomalies, setAnomalies] = useState<Anomaly[]>([])
  const [dismissed, setDismissed] = useState<Set<string>>(new Set())
  const [collapsed, setCollapsed] = useState(false)

  const fetchAnomalies = useCallback(() => {
    api
      .get('/analytics/anomalies')
      .then((res) => {
        const data = res.data?.data ?? res.data
        if (Array.isArray(data)) {
          setAnomalies(data)
        }
      })
      .catch(() => {})
  }, [])

  // Fetch on mount + every 15s
  useEffect(() => {
    fetchAnomalies()
    const interval = setInterval(fetchAnomalies, 15000)
    return () => clearInterval(interval)
  }, [fetchAnomalies])

  // WebSocket real-time updates
  useEffect(() => {
    const socket = getSocket()
    if (!socket) return

    const handleAnomaly = (data: unknown) => {
      if (data && typeof data === 'object') {
        const anomaly = data as Anomaly
        setAnomalies((prev) => {
          // Deduplicate
          const filtered = prev.filter((a) => a.id !== anomaly.id)
          return [anomaly, ...filtered].slice(0, 20)
        })
      }
    }

    socket.on('anomaly:detected', handleAnomaly)
    return () => {
      socket.off('anomaly:detected', handleAnomaly)
    }
  }, [])

  const handleDismiss = (id: string) => {
    setDismissed((prev) => new Set(prev).add(id))
  }

  const visibleAnomalies = anomalies.filter((a) => !dismissed.has(a.id))
  const hasAnomalies = visibleAnomalies.length > 0

  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden card-hover-lift hover:border-red-500/20 transition-all duration-300">
      {/* Header */}
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="w-full px-4 py-3 border-b border-border flex items-center justify-between hover:bg-secondary/20 transition-colors"
      >
        <div className="flex items-center gap-2.5">
          <div className="relative">
            <div className="h-8 w-8 rounded-lg bg-red-500/10 border border-red-500/20 flex items-center justify-center">
              <Brain className="h-4 w-4 text-red-400" />
            </div>
            {hasAnomalies && (
              <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-red-500 animate-live-pulse" />
            )}
          </div>
          <div className="text-left">
            <h3 className="text-sm font-semibold text-foreground">
              AI Anomaly Detection
            </h3>
            <p className="text-[10px] text-muted-foreground">
              Pattern analysis engine
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {hasAnomalies && (
            <span className="flex items-center justify-center h-5 min-w-[20px] px-1.5 rounded-full bg-red-500/15 text-red-400 text-[10px] font-bold border border-red-500/20">
              {visibleAnomalies.length}
            </span>
          )}
          {collapsed ? (
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          ) : (
            <ChevronUp className="h-4 w-4 text-muted-foreground" />
          )}
        </div>
      </button>

      {/* Content */}
      {!collapsed && (
        <div className="p-3">
          {hasAnomalies ? (
            <div className="space-y-2">
              {visibleAnomalies.map((anomaly) => (
                <AnomalyCard
                  key={anomaly.id}
                  anomaly={anomaly}
                  onDismiss={handleDismiss}
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-6 text-center">
              <div className="h-10 w-10 rounded-full bg-green-500/10 border border-green-500/20 flex items-center justify-center mb-2">
                <CheckCircle2 className="h-5 w-5 text-green-400" />
              </div>
              <p className="text-xs text-muted-foreground">
                No anomalies detected
              </p>
              <p className="text-[10px] text-muted-foreground/60 mt-0.5">
                Fleet operating normally
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
