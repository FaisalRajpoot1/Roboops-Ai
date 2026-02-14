import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Brain,
  Sparkles,
  ClipboardList,
  Settings,
  AlertTriangle,
  BatteryCharging,
  ChevronRight,
  CheckCircle2,
  XCircle,
  Clock,
  Zap,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'
import { getSocket } from '@/services/websocket'

// ── Types ─────────────────────────────────────────────────────────────────

interface AIDecision {
  id: string
  timestamp: string
  type: 'task_assignment' | 'fleet_optimization' | 'failure_recovery' | 'charging_recommendation'
  decision: {
    action: string
    confidence: number
    reasoning: string
    riskFactors?: string[]
  }
  outcome?: {
    success: boolean
  }
  model: 'gemini' | 'fallback'
}

interface DecisionStatsData {
  totalDecisions: number
  aiDecisions: number
  averageConfidence: number
  successRate: number
}

// ── Constants ─────────────────────────────────────────────────────────────

const TYPE_ICONS: Record<string, typeof ClipboardList> = {
  task_assignment: ClipboardList,
  fleet_optimization: Settings,
  failure_recovery: AlertTriangle,
  charging_recommendation: BatteryCharging,
}

const TYPE_COLORS: Record<string, string> = {
  task_assignment: 'text-blue-400',
  fleet_optimization: 'text-purple-400',
  failure_recovery: 'text-amber-400',
  charging_recommendation: 'text-green-400',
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

// ── Compact Decision Row ──────────────────────────────────────────────────

function CompactDecisionRow({
  decision,
  isNew,
}: {
  decision: AIDecision
  isNew: boolean
}) {
  const Icon = TYPE_ICONS[decision.type] || Zap
  const color = TYPE_COLORS[decision.type] || 'text-muted-foreground'
  const conf = decision.decision.confidence

  return (
    <div
      className={cn(
        'flex items-center gap-2.5 px-3 py-2 rounded-md transition-all duration-300',
        'hover:bg-secondary/40',
        isNew && 'animate-slide-in-from-left animate-flash-highlight'
      )}
    >
      {/* Type icon */}
      <div className={cn('shrink-0', color)}>
        <Icon className="h-3.5 w-3.5" />
      </div>

      {/* Action text */}
      <div className="flex-1 min-w-0">
        <p className="text-xs text-foreground/90 truncate leading-tight">
          {decision.decision.action}
        </p>
        <div className="flex items-center gap-1.5 mt-0.5">
          {decision.model === 'gemini' ? (
            <span className="text-[9px] font-semibold text-blue-400">AI</span>
          ) : (
            <span className="text-[9px] font-semibold text-muted-foreground">Rule</span>
          )}
          <span className="text-muted-foreground/20">|</span>
          <span
            className={cn(
              'text-[9px] font-mono font-bold tabular-nums',
              conf >= 0.8
                ? 'text-green-400'
                : conf >= 0.5
                  ? 'text-yellow-400'
                  : 'text-red-400'
            )}
          >
            {Math.round(conf * 100)}%
          </span>
          <span className="text-muted-foreground/20">|</span>
          {decision.outcome ? (
            decision.outcome.success ? (
              <CheckCircle2 className="h-2.5 w-2.5 text-green-400" />
            ) : (
              <XCircle className="h-2.5 w-2.5 text-red-400" />
            )
          ) : (
            <Clock className="h-2.5 w-2.5 text-muted-foreground/50" />
          )}
        </div>
      </div>

      {/* Timestamp */}
      <span className="text-[9px] text-muted-foreground/50 shrink-0 font-mono">
        {relativeTime(decision.timestamp)}
      </span>
    </div>
  )
}

// ── Main Widget ───────────────────────────────────────────────────────────

export default function AIDecisionWidget() {
  const navigate = useNavigate()
  const [decisions, setDecisions] = useState<AIDecision[]>([])
  const [stats, setStats] = useState<DecisionStatsData | null>(null)
  const [newIds, setNewIds] = useState<Set<string>>(new Set())
  const [hasNewActivity, setHasNewActivity] = useState(false)

  // ── Fetch initial data ──
  useEffect(() => {
    api
      .get('/ai/decisions?limit=5')
      .then((res) => {
        const data = res.data?.data ?? res.data
        if (Array.isArray(data)) {
          setDecisions(data)
        }
      })
      .catch(() => {})

    api
      .get('/ai/decisions/stats')
      .then((res) => {
        const data = res.data?.data ?? res.data
        if (data) setStats(data)
      })
      .catch(() => {})
  }, [])

  // ── WebSocket listeners ──
  useEffect(() => {
    const socket = getSocket()
    if (!socket) return

    const handleDecision = (data: unknown) => {
      if (data && typeof data === 'object') {
        const decision = data as AIDecision
        setDecisions((prev) => [decision, ...prev].slice(0, 5))
        setNewIds((prev) => new Set(prev).add(decision.id))
        setHasNewActivity(true)

        // Update stats optimistically
        setStats((prev) => {
          if (!prev) return prev
          return {
            ...prev,
            totalDecisions: prev.totalDecisions + 1,
            aiDecisions:
              decision.model === 'gemini'
                ? prev.aiDecisions + 1
                : prev.aiDecisions,
          }
        })

        setTimeout(() => {
          setNewIds((prev) => {
            const next = new Set(prev)
            next.delete(decision.id)
            return next
          })
          setHasNewActivity(false)
        }, 3000)
      }
    }

    socket.on('ai:decision', handleDecision)
    socket.on('ai:fleet_recommendation', handleDecision)

    return () => {
      socket.off('ai:decision', handleDecision)
      socket.off('ai:fleet_recommendation', handleDecision)
    }
  }, [])

  const avgConf = stats?.averageConfidence ?? 0
  const totalToday = stats?.totalDecisions ?? 0

  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden card-hover-lift hover:border-purple-500/30 transition-all duration-300">
      {/* Header */}
      <div className="px-4 py-3 border-b border-border flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="relative">
            <div
              className={cn(
                'h-8 w-8 rounded-lg bg-purple-500/10 border border-purple-500/20 flex items-center justify-center',
                hasNewActivity && 'animate-brain-pulse'
              )}
            >
              <Brain className="h-4.5 w-4.5 text-purple-400" />
            </div>
            {/* Decorative sparkle */}
            <Sparkles className="absolute -top-1 -right-1 h-3 w-3 text-purple-400/60 animate-sparkle" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-foreground">AI Brain</h3>
            <p className="text-[10px] text-muted-foreground">Gemini decision engine</p>
          </div>
        </div>

        {/* Pulsing indicator when new activity */}
        {hasNewActivity && (
          <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-purple-500/15 border border-purple-500/20 animate-scale-in">
            <span className="h-1.5 w-1.5 rounded-full bg-purple-400 animate-live-pulse" />
            <span className="text-[9px] font-medium text-purple-400">New</span>
          </span>
        )}
      </div>

      {/* Quick Stats Row */}
      <div className="grid grid-cols-2 divide-x divide-border border-b border-border">
        <div className="px-3 py-2.5 text-center">
          <p className="text-[9px] text-muted-foreground uppercase tracking-wider font-medium">
            Decisions
          </p>
          <p className="text-lg font-bold text-foreground tabular-nums">
            {totalToday}
          </p>
        </div>
        <div className="px-3 py-2.5 text-center">
          <p className="text-[9px] text-muted-foreground uppercase tracking-wider font-medium">
            Avg Confidence
          </p>
          <p
            className={cn(
              'text-lg font-bold tabular-nums',
              avgConf >= 0.8
                ? 'text-green-400'
                : avgConf >= 0.5
                  ? 'text-yellow-400'
                  : avgConf > 0
                    ? 'text-red-400'
                    : 'text-foreground'
            )}
          >
            {avgConf > 0 ? `${Math.round(avgConf * 100)}%` : '--'}
          </p>
        </div>
      </div>

      {/* Recent Decisions */}
      <div className="px-1 py-1.5">
        {decisions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-6 text-center">
            <Brain className="h-6 w-6 text-purple-400/30 mb-2" />
            <p className="text-[11px] text-muted-foreground">
              No AI decisions yet
            </p>
          </div>
        ) : (
          <div className="space-y-0.5">
            {decisions.slice(0, 5).map((d) => (
              <CompactDecisionRow
                key={d.id}
                decision={d}
                isNew={newIds.has(d.id)}
              />
            ))}
          </div>
        )}
      </div>

      {/* View All link */}
      <div className="px-4 py-2.5 border-t border-border">
        <button
          onClick={() => navigate('/ai-copilot')}
          className="flex items-center justify-center gap-1.5 w-full text-xs font-medium text-primary hover:text-primary/80 transition-colors group"
        >
          <span>View All Decisions</span>
          <ChevronRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
        </button>
      </div>
    </div>
  )
}
