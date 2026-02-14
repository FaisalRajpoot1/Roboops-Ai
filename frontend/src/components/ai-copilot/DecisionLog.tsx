import { useState, useEffect, useRef, useCallback } from 'react'
import {
  ClipboardList,
  Settings,
  AlertTriangle,
  BatteryCharging,
  Brain,
  ChevronDown,
  ChevronRight,
  Filter,
  CheckCircle2,
  XCircle,
  Clock,
  Sparkles,
  Loader2,
  ArrowDown,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'
import { getSocket } from '@/services/websocket'

// ── Types ─────────────────────────────────────────────────────────────────

export interface AIDecision {
  id: string
  timestamp: string
  type: 'task_assignment' | 'fleet_optimization' | 'failure_recovery' | 'charging_recommendation'
  input: {
    taskId?: string
    taskType?: string
    taskPriority?: string
    availableRobots: string[]
    fleetState: string
  }
  decision: {
    action: string
    selectedRobotId?: string
    selectedRobotName?: string
    reasoning: string
    confidence: number
    alternativeAction?: string
    riskFactors?: string[]
  }
  outcome?: {
    success: boolean
    actualTime?: number
    notes?: string
  }
  model: 'gemini' | 'fallback'
}

type DecisionType = AIDecision['type']

// ── Constants ─────────────────────────────────────────────────────────────

const DECISION_TYPE_CONFIG: Record<
  DecisionType,
  { icon: typeof ClipboardList; label: string; color: string; bg: string }
> = {
  task_assignment: {
    icon: ClipboardList,
    label: 'Task Assignment',
    color: 'text-blue-400',
    bg: 'bg-blue-500/10 border-blue-500/20',
  },
  fleet_optimization: {
    icon: Settings,
    label: 'Fleet Optimization',
    color: 'text-purple-400',
    bg: 'bg-purple-500/10 border-purple-500/20',
  },
  failure_recovery: {
    icon: AlertTriangle,
    label: 'Failure Recovery',
    color: 'text-amber-400',
    bg: 'bg-amber-500/10 border-amber-500/20',
  },
  charging_recommendation: {
    icon: BatteryCharging,
    label: 'Charging',
    color: 'text-green-400',
    bg: 'bg-green-500/10 border-green-500/20',
  },
}

const MAX_VISIBLE = 50

// ── Helpers ───────────────────────────────────────────────────────────────

function relativeTime(dateStr: string): string {
  const now = Date.now()
  const then = new Date(dateStr).getTime()
  const diffMs = now - then
  const diffSec = Math.floor(diffMs / 1000)

  if (diffSec < 5) return 'just now'
  if (diffSec < 60) return `${diffSec}s ago`
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDay = Math.floor(diffHr / 24)
  return `${diffDay}d ago`
}

function confidenceColor(confidence: number): {
  bar: string
  text: string
  bg: string
} {
  if (confidence >= 0.8) return { bar: 'bg-green-500', text: 'text-green-400', bg: 'bg-green-500/10' }
  if (confidence >= 0.5) return { bar: 'bg-yellow-500', text: 'text-yellow-400', bg: 'bg-yellow-500/10' }
  return { bar: 'bg-red-500', text: 'text-red-400', bg: 'bg-red-500/10' }
}

// ── Decision Entry Component ──────────────────────────────────────────────

function DecisionEntry({
  decision,
  isNew,
}: {
  decision: AIDecision
  isNew: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const config = DECISION_TYPE_CONFIG[decision.type]
  const Icon = config.icon
  const conf = confidenceColor(decision.decision.confidence)

  return (
    <div
      className={cn(
        'group relative border border-border/60 rounded-lg p-3.5 transition-all duration-300',
        'hover:border-border hover:bg-secondary/30',
        isNew && 'animate-slide-in-from-left animate-flash-highlight'
      )}
    >
      {/* Timeline connector dot */}
      <div className="absolute -left-[25px] top-4 w-2.5 h-2.5 rounded-full border-2 border-background bg-border group-hover:bg-primary/60 transition-colors" />

      {/* Top row: type icon, action, timestamp, badges */}
      <div className="flex items-start gap-3">
        {/* Type icon */}
        <div
          className={cn(
            'h-8 w-8 rounded-lg border flex items-center justify-center shrink-0',
            config.bg
          )}
        >
          <Icon className={cn('h-4 w-4', config.color)} />
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          {/* Action + meta row */}
          <div className="flex items-start justify-between gap-2 mb-1">
            <p className="text-sm font-medium text-foreground leading-snug">
              {decision.decision.action}
            </p>
            <span className="text-[10px] text-muted-foreground/60 whitespace-nowrap shrink-0 mt-0.5 font-mono">
              {relativeTime(decision.timestamp)}
            </span>
          </div>

          {/* Type label + model badge + outcome */}
          <div className="flex flex-wrap items-center gap-1.5 mb-2">
            <span className={cn('text-[10px] font-medium', config.color)}>
              {config.label}
            </span>

            <span className="text-muted-foreground/30">|</span>

            {/* Model badge */}
            {decision.model === 'gemini' ? (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-500/15 text-blue-400 border border-blue-500/20">
                <Sparkles className="h-2.5 w-2.5" />
                AI
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-secondary text-muted-foreground border border-border/50">
                Rule-based
              </span>
            )}

            {/* Outcome badge */}
            {decision.outcome && (
              <>
                <span className="text-muted-foreground/30">|</span>
                {decision.outcome.success ? (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-green-400">
                    <CheckCircle2 className="h-3 w-3" />
                    Success
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-red-400">
                    <XCircle className="h-3 w-3" />
                    Failed
                  </span>
                )}
              </>
            )}
            {!decision.outcome && (
              <>
                <span className="text-muted-foreground/30">|</span>
                <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-muted-foreground">
                  <Clock className="h-3 w-3" />
                  Pending
                </span>
              </>
            )}
          </div>

          {/* Confidence bar */}
          <div className="flex items-center gap-2 mb-2">
            <div className="flex-1 h-1.5 bg-secondary rounded-full overflow-hidden">
              <div
                className={cn('h-full rounded-full animate-fill-bar', conf.bar)}
                style={{ width: `${Math.round(decision.decision.confidence * 100)}%` }}
              />
            </div>
            <span className={cn('text-[10px] font-mono font-bold tabular-nums', conf.text)}>
              {Math.round(decision.decision.confidence * 100)}%
            </span>
          </div>

          {/* Risk factor tags */}
          {decision.decision.riskFactors && decision.decision.riskFactors.length > 0 && (
            <div className="flex flex-wrap gap-1 mb-2">
              {decision.decision.riskFactors.map((risk, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium rounded bg-amber-500/10 text-amber-400/80 border border-amber-500/15"
                >
                  {risk}
                </span>
              ))}
            </div>
          )}

          {/* Expand/collapse reasoning */}
          <button
            onClick={() => setExpanded(!expanded)}
            className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            {expanded ? (
              <ChevronDown className="h-3 w-3" />
            ) : (
              <ChevronRight className="h-3 w-3" />
            )}
            {expanded ? 'Hide reasoning' : 'Show reasoning'}
          </button>

          {/* Reasoning panel */}
          {expanded && (
            <div className="mt-2 p-3 rounded-md bg-background/50 border border-border/40 animate-scale-in">
              <p className="text-xs text-muted-foreground leading-relaxed font-mono whitespace-pre-wrap">
                {decision.decision.reasoning}
              </p>
              {decision.decision.alternativeAction && (
                <div className="mt-2 pt-2 border-t border-border/30">
                  <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Alternative:
                  </span>
                  <p className="text-xs text-muted-foreground/80 mt-0.5">
                    {decision.decision.alternativeAction}
                  </p>
                </div>
              )}
              {decision.input.taskType && (
                <div className="mt-2 pt-2 border-t border-border/30 flex flex-wrap gap-x-4 gap-y-1">
                  {decision.input.taskType && (
                    <span className="text-[10px] text-muted-foreground">
                      <span className="font-semibold">Task:</span> {decision.input.taskType}
                    </span>
                  )}
                  {decision.input.taskPriority && (
                    <span className="text-[10px] text-muted-foreground">
                      <span className="font-semibold">Priority:</span> {decision.input.taskPriority}
                    </span>
                  )}
                  {decision.decision.selectedRobotName && (
                    <span className="text-[10px] text-muted-foreground">
                      <span className="font-semibold">Robot:</span> {decision.decision.selectedRobotName}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Filter Bar ────────────────────────────────────────────────────────────

const FILTER_OPTIONS: { value: DecisionType | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'task_assignment', label: 'Tasks' },
  { value: 'fleet_optimization', label: 'Fleet' },
  { value: 'failure_recovery', label: 'Recovery' },
  { value: 'charging_recommendation', label: 'Charging' },
]

// ── Main DecisionLog Component ────────────────────────────────────────────

export default function DecisionLog() {
  const [decisions, setDecisions] = useState<AIDecision[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<DecisionType | 'all'>('all')
  const [newIds, setNewIds] = useState<Set<string>>(new Set())
  const [showScrollBtn, setShowScrollBtn] = useState(false)

  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const isAtBottomRef = useRef(true)

  // ── Fetch initial data ──
  useEffect(() => {
    setLoading(true)
    api
      .get('/ai/decisions?limit=50')
      .then((res) => {
        const data = res.data?.data ?? res.data
        if (Array.isArray(data)) {
          setDecisions(data)
        }
      })
      .catch(() => {
        // API may not be ready yet
      })
      .finally(() => setLoading(false))
  }, [])

  // ── WebSocket listeners ──
  useEffect(() => {
    const socket = getSocket()
    if (!socket) return

    const handleDecision = (data: unknown) => {
      if (data && typeof data === 'object') {
        const decision = data as AIDecision
        setDecisions((prev) => {
          const updated = [decision, ...prev]
          // Keep max entries
          return updated.slice(0, MAX_VISIBLE + 20)
        })
        setNewIds((prev) => new Set(prev).add(decision.id))
        // Clear the "new" highlight after animation completes
        setTimeout(() => {
          setNewIds((prev) => {
            const next = new Set(prev)
            next.delete(decision.id)
            return next
          })
        }, 2000)
      }
    }

    const handleFleetRecommendation = (data: unknown) => {
      // Fleet recommendations can also be shown as decisions
      if (data && typeof data === 'object') {
        const rec = data as AIDecision
        if (rec.id && rec.decision) {
          handleDecision(rec)
        }
      }
    }

    socket.on('ai:decision', handleDecision)
    socket.on('ai:fleet_recommendation', handleFleetRecommendation)

    return () => {
      socket.off('ai:decision', handleDecision)
      socket.off('ai:fleet_recommendation', handleFleetRecommendation)
    }
  }, [])

  // ── Auto-scroll logic ──
  const scrollToBottom = useCallback(() => {
    const container = scrollContainerRef.current
    if (container) {
      container.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }, [])

  const handleScroll = useCallback(() => {
    const container = scrollContainerRef.current
    if (!container) return
    // "At top" since newest are at top
    isAtBottomRef.current = container.scrollTop < 50
    setShowScrollBtn(container.scrollTop > 200)
  }, [])

  // ── Filtering ──
  const filteredDecisions = filter === 'all'
    ? decisions
    : decisions.filter((d) => d.type === filter)

  const visibleDecisions = filteredDecisions.slice(0, MAX_VISIBLE)

  // ── Stats ──
  const aiCount = decisions.filter((d) => d.model === 'gemini').length
  const totalCount = decisions.length

  return (
    <div className="h-full flex flex-col bg-card border border-border rounded-lg overflow-hidden animate-fade-in">
      {/* Header */}
      <div className="px-4 py-3 border-b border-border">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-purple-500/10 border border-purple-500/20 flex items-center justify-center">
              <Brain className="h-4.5 w-4.5 text-purple-400" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-foreground">Decision Log</h3>
              <p className="text-[10px] text-muted-foreground">
                {totalCount} decisions {aiCount > 0 && (
                  <span className="text-blue-400">-- {aiCount} AI-powered</span>
                )}
              </p>
            </div>
          </div>

          {/* Live indicator */}
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-green-500/10 border border-green-500/20">
            <span className="h-1.5 w-1.5 rounded-full bg-green-500 animate-live-pulse" />
            <span className="text-[10px] font-medium text-green-400 uppercase tracking-wider">
              Live
            </span>
          </div>
        </div>

        {/* Filter pills */}
        <div className="flex items-center gap-1.5">
          <Filter className="h-3 w-3 text-muted-foreground/50 shrink-0" />
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => setFilter(opt.value)}
              className={cn(
                'px-2 py-0.5 text-[10px] font-medium rounded-md transition-all duration-200',
                filter === opt.value
                  ? 'bg-primary/15 text-primary border border-primary/25'
                  : 'text-muted-foreground hover:text-foreground hover:bg-secondary border border-transparent'
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Decision list */}
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-4 py-3 relative"
      >
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <Loader2 className="h-8 w-8 text-primary animate-spin mb-3" />
            <p className="text-sm text-muted-foreground">Loading decisions...</p>
          </div>
        ) : visibleDecisions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center animate-fade-in">
            <div className="h-16 w-16 rounded-full bg-purple-500/10 border border-purple-500/20 flex items-center justify-center mb-4 animate-float">
              <Brain className="h-8 w-8 text-purple-400/60" />
            </div>
            <h3 className="text-base font-semibold text-foreground mb-1">
              No decisions yet
            </h3>
            <p className="text-sm text-muted-foreground max-w-sm">
              {filter !== 'all'
                ? 'No decisions match this filter. Try selecting "All".'
                : 'Gemini AI decisions will appear here in real-time as the fleet operates.'}
            </p>
          </div>
        ) : (
          /* Timeline layout */
          <div className="relative pl-5">
            {/* Timeline vertical line */}
            <div className="absolute left-[4px] top-0 bottom-0 w-px bg-border/60" />

            <div className="space-y-3">
              {visibleDecisions.map((decision) => (
                <DecisionEntry
                  key={decision.id}
                  decision={decision}
                  isNew={newIds.has(decision.id)}
                />
              ))}
            </div>

            {/* Load more indicator */}
            {filteredDecisions.length > MAX_VISIBLE && (
              <div className="text-center py-4">
                <span className="text-xs text-muted-foreground">
                  Showing {MAX_VISIBLE} of {filteredDecisions.length} decisions
                </span>
              </div>
            )}
          </div>
        )}

        {/* Scroll to top button */}
        {showScrollBtn && (
          <button
            onClick={scrollToBottom}
            className="sticky bottom-3 left-1/2 -translate-x-1/2 mx-auto flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-primary text-primary-foreground rounded-full shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all animate-scale-in"
          >
            <ArrowDown className="h-3 w-3 rotate-180" />
            Scroll to latest
          </button>
        )}
      </div>
    </div>
  )
}
