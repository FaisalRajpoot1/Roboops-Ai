import { useState, useEffect, useCallback } from 'react'
import {
  Cpu,
  Bot,
  ChevronDown,
  ChevronUp,
  Clock,
  Layers,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'
import { getSocket } from '@/services/websocket'

// ── Types ─────────────────────────────────────────────────────────────────

interface CoordinationDecision {
  id: string
  timestamp: string
  taskType: string
  taskId: string
  selectedRobot: { id: string; name: string }
  reason: string
  alternativesConsidered: Array<{
    id: string
    name: string
    reason: string
  }>
  confidence: number
}

// ── Constants ─────────────────────────────────────────────────────────────

const TASK_TYPE_COLORS: Record<string, string> = {
  medication: 'bg-blue-500/15 text-blue-400 border-blue-500/20',
  lab_sample: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20',
  supplies: 'bg-amber-500/15 text-amber-400 border-amber-500/20',
  equipment: 'bg-purple-500/15 text-purple-400 border-purple-500/20',
}

const TASK_TYPE_LABELS: Record<string, string> = {
  medication: 'Medication',
  lab_sample: 'Lab Sample',
  supplies: 'Supplies',
  equipment: 'Equipment',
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

// ── Decision Card ─────────────────────────────────────────────────────────

function DecisionCard({
  decision,
  isNew,
  compact,
}: {
  decision: CoordinationDecision
  isNew: boolean
  compact: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const confPercent = Math.round(decision.confidence * 100)
  const taskColor = TASK_TYPE_COLORS[decision.taskType] || 'bg-gray-500/15 text-gray-400 border-gray-500/20'
  const taskLabel = TASK_TYPE_LABELS[decision.taskType] || decision.taskType

  if (compact) {
    return (
      <div
        className={cn(
          'flex items-center gap-2.5 px-3 py-2 rounded-md transition-all duration-300',
          'hover:bg-secondary/40',
          isNew && 'animate-slide-in-from-left animate-flash-highlight'
        )}
      >
        <Bot className="h-3.5 w-3.5 text-green-400 shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-xs text-foreground/90 truncate leading-tight">
            {decision.selectedRobot.name}
          </p>
        </div>
        <span className={cn('text-[9px] font-medium px-1.5 py-0.5 rounded-full border', taskColor)}>
          {taskLabel}
        </span>
        <span className="text-[9px] text-muted-foreground/50 shrink-0 font-mono">
          {relativeTime(decision.timestamp)}
        </span>
      </div>
    )
  }

  return (
    <div
      className={cn(
        'rounded-lg border border-border bg-secondary/20 p-3 transition-all duration-300',
        'hover:bg-secondary/40 hover:border-border/80',
        isNew && 'animate-slide-in-from-left animate-flash-highlight border-green-500/30'
      )}
    >
      {/* Top row: robot + task type + timestamp */}
      <div className="flex items-center gap-2 mb-2">
        <div className="flex items-center gap-1.5 flex-1 min-w-0">
          <div className="h-6 w-6 rounded-md bg-green-500/10 border border-green-500/20 flex items-center justify-center shrink-0">
            <Bot className="h-3.5 w-3.5 text-green-400" />
          </div>
          <span className="text-sm font-medium text-foreground truncate">
            {decision.selectedRobot.name}
          </span>
        </div>
        <span className={cn('text-[9px] font-medium px-1.5 py-0.5 rounded-full border shrink-0', taskColor)}>
          {taskLabel}
        </span>
        <span className="flex items-center gap-1 text-[9px] text-muted-foreground/60 shrink-0 font-mono">
          <Clock className="h-2.5 w-2.5" />
          {relativeTime(decision.timestamp)}
        </span>
      </div>

      {/* AI reasoning */}
      <p className="text-xs text-muted-foreground leading-relaxed mb-2">
        {decision.reason}
      </p>

      {/* Confidence bar */}
      <div className="flex items-center gap-2 mb-2">
        <span className="text-[9px] text-muted-foreground/60 uppercase tracking-wider font-medium">
          Confidence
        </span>
        <div className="flex-1 h-1.5 rounded-full bg-secondary overflow-hidden">
          <div
            className={cn(
              'h-full rounded-full transition-all duration-500',
              confPercent >= 80 ? 'bg-green-500' : confPercent >= 50 ? 'bg-yellow-500' : 'bg-red-500'
            )}
            style={{ width: `${confPercent}%` }}
          />
        </div>
        <span
          className={cn(
            'text-[10px] font-mono font-bold tabular-nums',
            confPercent >= 80 ? 'text-green-400' : confPercent >= 50 ? 'text-yellow-400' : 'text-red-400'
          )}
        >
          {confPercent}%
        </span>
      </div>

      {/* Alternatives considered (expandable) */}
      {decision.alternativesConsidered.length > 0 && (
        <div>
          <button
            onClick={() => setExpanded(!expanded)}
            className="flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground/80 transition-colors"
          >
            {expanded ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
            <span>
              {decision.alternativesConsidered.length} alternative{decision.alternativesConsidered.length !== 1 ? 's' : ''} considered
            </span>
          </button>
          {expanded && (
            <div className="mt-1.5 space-y-1 pl-4 border-l border-border/50">
              {decision.alternativesConsidered.map((alt) => (
                <div key={alt.id} className="flex items-start gap-1.5">
                  <Bot className="h-3 w-3 text-muted-foreground/40 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <span className="text-[10px] font-medium text-muted-foreground">
                      {alt.name}
                    </span>
                    <span className="text-[10px] text-muted-foreground/50"> — {alt.reason}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── Main Panel ────────────────────────────────────────────────────────────

export default function CoordinationPanel() {
  const [decisions, setDecisions] = useState<CoordinationDecision[]>([])
  const [newIds, setNewIds] = useState<Set<string>>(new Set())
  const [compact, setCompact] = useState(false)
  const [hasNewActivity, setHasNewActivity] = useState(false)

  // ── Fetch initial data on mount ──
  useEffect(() => {
    api
      .get('/ai/coordination-log')
      .then((res) => {
        const data = res.data?.data ?? res.data
        if (Array.isArray(data)) {
          setDecisions(data.slice(0, 10))
        }
      })
      .catch(() => {})
  }, [])

  // ── WebSocket listener ──
  const handleDecision = useCallback((data: unknown) => {
    if (data && typeof data === 'object') {
      const decision = data as CoordinationDecision
      setDecisions((prev) => [decision, ...prev].slice(0, 10))
      setNewIds((prev) => new Set(prev).add(decision.id))
      setHasNewActivity(true)

      setTimeout(() => {
        setNewIds((prev) => {
          const next = new Set(prev)
          next.delete(decision.id)
          return next
        })
        setHasNewActivity(false)
      }, 3000)
    }
  }, [])

  useEffect(() => {
    const socket = getSocket()
    if (!socket) return

    socket.on('coordination:decision', handleDecision)

    return () => {
      socket.off('coordination:decision', handleDecision)
    }
  }, [handleDecision])

  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden card-hover-lift hover:border-cyan-500/30 transition-all duration-300">
      {/* Header */}
      <div className="px-4 py-3 border-b border-border flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="relative">
            <div
              className={cn(
                'h-8 w-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center',
                hasNewActivity && 'animate-brain-pulse'
              )}
            >
              <Cpu className="h-4.5 w-4.5 text-cyan-400" />
            </div>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">AI Fleet Coordination</h3>
            <p className="text-[10px] text-muted-foreground">Multi-robot task reasoning</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Live indicator */}
          <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-green-500/10 border border-green-500/20">
            <span className="h-1.5 w-1.5 rounded-full bg-green-500 animate-live-pulse" />
            <span className="text-[9px] font-medium text-green-400 uppercase tracking-wider">
              Live
            </span>
          </span>

          {/* Compact toggle */}
          <button
            onClick={() => setCompact((v) => !v)}
            className={cn(
              'flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[9px] font-medium transition-colors',
              compact
                ? 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/20'
                : 'bg-secondary text-muted-foreground hover:text-foreground border border-transparent'
            )}
            title={compact ? 'Switch to detailed view' : 'Switch to compact view'}
          >
            <Layers className="h-2.5 w-2.5" />
            {compact ? 'Compact' : 'Detailed'}
          </button>
        </div>
      </div>

      {/* Decisions list */}
      <div className={cn('overflow-y-auto', compact ? 'max-h-[280px]' : 'max-h-[400px]')}>
        {decisions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center px-4">
            <Cpu className="h-6 w-6 text-cyan-400/30 mb-2" />
            <p className="text-[11px] text-muted-foreground">
              Waiting for next task assignment...
            </p>
            <p className="text-[10px] text-muted-foreground/50 mt-1">
              Coordination decisions will appear here in real-time
            </p>
          </div>
        ) : (
          <div className={cn(compact ? 'px-1 py-1.5 space-y-0.5' : 'p-3 space-y-2')}>
            {decisions.map((d) => (
              <DecisionCard
                key={d.id}
                decision={d}
                isNew={newIds.has(d.id)}
                compact={compact}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
