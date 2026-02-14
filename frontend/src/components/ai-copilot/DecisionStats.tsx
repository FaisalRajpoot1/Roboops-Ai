import { useState, useEffect, useRef } from 'react'
import {
  Brain,
  Sparkles,
  TrendingUp,
  Target,
  Bot,
  Zap,
  BarChart3,
  CheckCircle2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'

// ── Types ─────────────────────────────────────────────────────────────────

interface DecisionStatsData {
  totalDecisions: number
  aiDecisions: number
  fallbackDecisions: number
  averageConfidence: number
  successRate: number
  mostActiveRobot: {
    name: string
    decisions: number
  } | null
  decisionsByType: {
    task_assignment: number
    fleet_optimization: number
    failure_recovery: number
    charging_recommendation: number
  }
}

// ── Animated Counter ──────────────────────────────────────────────────────

function AnimatedCounter({
  value,
  suffix = '',
  decimals = 0,
}: {
  value: number
  suffix?: string
  decimals?: number
}) {
  const [display, setDisplay] = useState(0)
  const prevRef = useRef(0)

  useEffect(() => {
    const start = prevRef.current
    const end = value
    const duration = 800
    const startTime = performance.now()

    function animate(now: number) {
      const elapsed = now - startTime
      const progress = Math.min(elapsed / duration, 1)
      // Ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3)
      const current = start + (end - start) * eased

      setDisplay(current)

      if (progress < 1) {
        requestAnimationFrame(animate)
      } else {
        prevRef.current = end
      }
    }

    requestAnimationFrame(animate)
  }, [value])

  return (
    <span className="tabular-nums">
      {decimals > 0 ? display.toFixed(decimals) : Math.round(display)}
      {suffix}
    </span>
  )
}

// ── Donut Chart (SVG) ─────────────────────────────────────────────────────

function MiniDonut({
  aiRatio,
  size = 64,
}: {
  aiRatio: number
  size?: number
}) {
  const strokeWidth = 6
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const aiDash = circumference * aiRatio
  const fallbackDash = circumference * (1 - aiRatio)

  return (
    <svg width={size} height={size} className="transform -rotate-90">
      {/* Fallback segment */}
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        className="text-secondary"
        strokeDasharray={`${fallbackDash} ${circumference}`}
        strokeDashoffset={0}
        strokeLinecap="round"
      />
      {/* AI segment */}
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        className="text-blue-500"
        strokeDasharray={`${aiDash} ${circumference}`}
        strokeDashoffset={-fallbackDash}
        strokeLinecap="round"
        style={{
          transition: 'stroke-dasharray 800ms ease-out, stroke-dashoffset 800ms ease-out',
        }}
      />
    </svg>
  )
}

// ── Stat Card ─────────────────────────────────────────────────────────────

function StatItem({
  icon: Icon,
  iconColor,
  iconBg,
  label,
  value,
  subtitle,
}: {
  icon: typeof Brain
  iconColor: string
  iconBg: string
  label: string
  value: React.ReactNode
  subtitle?: string
}) {
  return (
    <div className="flex items-center gap-3 p-3 rounded-lg bg-secondary/30 border border-border/40 hover:bg-secondary/50 transition-colors">
      <div
        className={cn(
          'h-9 w-9 rounded-lg flex items-center justify-center shrink-0',
          iconBg
        )}
      >
        <Icon className={cn('h-4.5 w-4.5', iconColor)} />
      </div>
      <div className="min-w-0">
        <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">
          {label}
        </p>
        <p className="text-lg font-bold text-foreground leading-tight">
          {value}
        </p>
        {subtitle && (
          <p className="text-[10px] text-muted-foreground/60">{subtitle}</p>
        )}
      </div>
    </div>
  )
}

// ── Main Component ────────────────────────────────────────────────────────

export default function DecisionStats() {
  const [stats, setStats] = useState<DecisionStatsData | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api
      .get('/ai/decisions/stats')
      .then((res) => {
        const data = res.data?.data ?? res.data
        setStats(data)
      })
      .catch(() => {
        // Stats API may not be available
      })
      .finally(() => setLoading(false))
  }, [])

  // Default/fallback data
  const data: DecisionStatsData = stats || {
    totalDecisions: 0,
    aiDecisions: 0,
    fallbackDecisions: 0,
    averageConfidence: 0,
    successRate: 0,
    mostActiveRobot: null,
    decisionsByType: {
      task_assignment: 0,
      fleet_optimization: 0,
      failure_recovery: 0,
      charging_recommendation: 0,
    },
  }

  const aiRatio =
    data.totalDecisions > 0
      ? data.aiDecisions / data.totalDecisions
      : 0

  if (loading) {
    return (
      <div className="rounded-lg border border-border bg-card p-6 animate-fade-in">
        <div className="flex items-center gap-2 mb-4">
          <div className="h-5 w-5 rounded animate-skeleton" />
          <div className="h-4 w-32 rounded animate-skeleton" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-20 rounded-lg animate-skeleton" />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden animate-slide-up">
      {/* Header */}
      <div className="px-4 py-3 border-b border-border">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-semibold text-foreground">Decision Insights</h3>
        </div>
        <p className="text-[10px] text-muted-foreground mt-0.5">
          AI decision-making performance at a glance
        </p>
      </div>

      <div className="p-4 space-y-4">
        {/* AI vs Fallback - Donut + legend */}
        <div className="flex items-center gap-4 p-3 rounded-lg bg-secondary/30 border border-border/40">
          <div className="relative shrink-0">
            <MiniDonut aiRatio={aiRatio} size={64} />
            <div className="absolute inset-0 flex items-center justify-center">
              <Sparkles className="h-4 w-4 text-blue-400" />
            </div>
          </div>
          <div className="flex-1 min-w-0 space-y-1.5">
            <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">
              AI vs Rule-based
            </p>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-blue-500" />
              <span className="text-xs text-foreground font-medium">
                Gemini AI: <span className="font-bold">{data.aiDecisions}</span>
              </span>
              <span className="text-xs text-muted-foreground">
                ({data.totalDecisions > 0 ? Math.round(aiRatio * 100) : 0}%)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-secondary" />
              <span className="text-xs text-foreground font-medium">
                Fallback: <span className="font-bold">{data.fallbackDecisions}</span>
              </span>
              <span className="text-xs text-muted-foreground">
                ({data.totalDecisions > 0 ? Math.round((1 - aiRatio) * 100) : 0}%)
              </span>
            </div>
          </div>
        </div>

        {/* Stats grid */}
        <div className="grid grid-cols-2 gap-3">
          <StatItem
            icon={Brain}
            iconColor="text-purple-400"
            iconBg="bg-purple-500/10"
            label="Total Decisions"
            value={<AnimatedCounter value={data.totalDecisions} />}
            subtitle="all time"
          />
          <StatItem
            icon={Target}
            iconColor="text-blue-400"
            iconBg="bg-blue-500/10"
            label="Avg Confidence"
            value={
              <AnimatedCounter
                value={data.averageConfidence * 100}
                suffix="%"
                decimals={1}
              />
            }
          />
          <StatItem
            icon={CheckCircle2}
            iconColor="text-green-400"
            iconBg="bg-green-500/10"
            label="Success Rate"
            value={
              <AnimatedCounter
                value={data.successRate * 100}
                suffix="%"
                decimals={1}
              />
            }
          />
          {data.mostActiveRobot ? (
            <StatItem
              icon={Bot}
              iconColor="text-cyan-400"
              iconBg="bg-cyan-500/10"
              label="Most Active Robot"
              value={
                <span className="text-base truncate">{data.mostActiveRobot.name}</span>
              }
              subtitle={`${data.mostActiveRobot.decisions} decisions`}
            />
          ) : (
            <StatItem
              icon={Zap}
              iconColor="text-amber-400"
              iconBg="bg-amber-500/10"
              label="Uptime"
              value={<AnimatedCounter value={100} suffix="%" />}
            />
          )}
        </div>

        {/* Decision type breakdown */}
        <div className="space-y-2">
          <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium px-1">
            By Category
          </p>
          {(
            [
              { key: 'task_assignment', label: 'Task Assignment', color: 'bg-blue-500' },
              { key: 'fleet_optimization', label: 'Fleet Optimization', color: 'bg-purple-500' },
              { key: 'failure_recovery', label: 'Failure Recovery', color: 'bg-amber-500' },
              { key: 'charging_recommendation', label: 'Charging', color: 'bg-green-500' },
            ] as const
          ).map((cat) => {
            const count = data.decisionsByType[cat.key] || 0
            const pct = data.totalDecisions > 0 ? (count / data.totalDecisions) * 100 : 0
            return (
              <div key={cat.key} className="flex items-center gap-2">
                <span className="text-[10px] text-muted-foreground w-28 shrink-0 truncate">
                  {cat.label}
                </span>
                <div className="flex-1 h-1.5 bg-secondary rounded-full overflow-hidden">
                  <div
                    className={cn('h-full rounded-full transition-all duration-700', cat.color)}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="text-[10px] font-mono text-muted-foreground w-8 text-right tabular-nums">
                  {count}
                </span>
              </div>
            )
          })}
        </div>

        {/* Bottom note */}
        <div className="flex items-center gap-2 p-2 rounded-md bg-primary/5 border border-primary/10">
          <TrendingUp className="h-3.5 w-3.5 text-primary shrink-0" />
          <p className="text-[10px] text-muted-foreground leading-relaxed">
            {data.aiDecisions > 0
              ? `Gemini AI has made ${data.aiDecisions} intelligent decisions with ${Math.round(data.averageConfidence * 100)}% average confidence.`
              : 'Decision stats will populate as Gemini AI makes fleet decisions.'}
          </p>
        </div>
      </div>
    </div>
  )
}
