import { useState, useEffect, useCallback } from 'react'
import {
  Target,
  AlertTriangle,
  Clock,
  TrendingUp,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  XCircle,
} from 'lucide-react'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { cn } from '@/lib/utils'
import api from '@/services/api'

// ── Types ─────────────────────────────────────────────────────────────────

interface PriorityCompliance {
  total: number
  met: number
  compliance: number
}

interface SLABreach {
  taskId: string
  taskType: string
  priority: string
  expectedTime: number
  actualTime: number
  robotName: string
  breachedAt: string
}

interface AtRiskTask {
  taskId: string
  taskType: string
  priority: string
  elapsed: number
  threshold: number
  percentUsed: number
  robotName: string
}

interface SLAMetrics {
  overallCompliance: number
  byPriority: Record<string, PriorityCompliance>
  breaches: SLABreach[]
  currentAtRisk: AtRiskTask[]
  trend: number[]
}

// ── Helpers ───────────────────────────────────────────────────────────────

function getComplianceColor(value: number): string {
  if (value >= 90) return 'text-green-400'
  if (value >= 70) return 'text-yellow-400'
  return 'text-red-400'
}

function getComplianceBg(value: number): string {
  if (value >= 90) return 'bg-green-500'
  if (value >= 70) return 'bg-yellow-500'
  return 'bg-red-500'
}

function getComplianceRingColor(value: number): string {
  if (value >= 90) return '#22c55e'
  if (value >= 70) return '#eab308'
  return '#ef4444'
}

function getPriorityLabel(p: string): string {
  return p.charAt(0).toUpperCase() + p.slice(1)
}

function getPriorityColor(p: string): string {
  switch (p) {
    case 'urgent': return 'bg-red-500'
    case 'high': return 'bg-orange-500'
    case 'medium': return 'bg-yellow-500'
    case 'low': return 'bg-green-500'
    default: return 'bg-gray-500'
  }
}

function formatSeconds(sec: number): string {
  if (sec < 60) return `${sec}s`
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return s > 0 ? `${m}m ${s}s` : `${m}m`
}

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

const TASK_TYPE_LABELS: Record<string, string> = {
  medication: 'Medication Delivery',
  lab_sample: 'Lab Sample Transport',
  supplies: 'Supply Delivery',
  equipment: 'Equipment Transfer',
}

// ── Main Component ───────────────────────────────────────────────────────

export default function SLAMonitor() {
  const [metrics, setMetrics] = useState<SLAMetrics | null>(null)
  const [collapsed, setCollapsed] = useState(false)

  const fetchMetrics = useCallback(() => {
    api
      .get('/analytics/sla')
      .then((res) => {
        const data = res.data?.data ?? res.data
        if (data) setMetrics(data)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    fetchMetrics()
    const interval = setInterval(fetchMetrics, 15000)
    return () => clearInterval(interval)
  }, [fetchMetrics])

  const compliance = metrics?.overallCompliance ?? 100
  const trendData = (metrics?.trend ?? []).map((v, i) => ({ period: `T${i + 1}`, compliance: v }))

  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden card-hover-lift hover:border-purple-500/20 transition-all duration-300">
      {/* Header */}
      <button
        onClick={() => setCollapsed(!collapsed)}
        className="w-full px-4 py-3 border-b border-border flex items-center justify-between hover:bg-secondary/20 transition-colors"
      >
        <div className="flex items-center gap-2.5">
          <div className="relative">
            <div className="h-8 w-8 rounded-lg bg-purple-500/10 border border-purple-500/20 flex items-center justify-center">
              <Target className="h-4 w-4 text-purple-400" />
            </div>
            {metrics && metrics.currentAtRisk.length > 0 && (
              <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-red-500 animate-live-pulse" />
            )}
          </div>
          <div className="text-left">
            <h3 className="text-sm font-semibold text-foreground">SLA Compliance</h3>
            <p className="text-[10px] text-muted-foreground">Service level agreement tracking</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={cn(
              'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border',
              compliance >= 90
                ? 'bg-green-500/15 text-green-400 border-green-500/20'
                : compliance >= 70
                  ? 'bg-yellow-500/15 text-yellow-400 border-yellow-500/20'
                  : 'bg-red-500/15 text-red-400 border-red-500/20'
            )}
          >
            {Math.round(compliance)}%
          </span>
          {collapsed ? (
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          ) : (
            <ChevronUp className="h-4 w-4 text-muted-foreground" />
          )}
        </div>
      </button>

      {/* Content */}
      {!collapsed && metrics && (
        <div className="p-4 space-y-4">
          {/* Overall Compliance Gauge */}
          <div className="flex items-center gap-4">
            <div className="relative h-20 w-20 shrink-0">
              <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80">
                <circle
                  cx="40" cy="40" r="34"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="6"
                  className="text-secondary"
                />
                <circle
                  cx="40" cy="40" r="34"
                  fill="none"
                  stroke={getComplianceRingColor(compliance)}
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={`${(compliance / 100) * 213.6} 213.6`}
                  className="transition-all duration-1000"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className={cn('text-lg font-bold tabular-nums', getComplianceColor(compliance))}>
                  {Math.round(compliance)}%
                </span>
                <span className="text-[8px] text-muted-foreground uppercase tracking-wider">SLA</span>
              </div>
            </div>
            <div className="flex-1 space-y-1.5">
              <p className="text-xs font-medium text-foreground">Overall Compliance</p>
              <p className="text-[10px] text-muted-foreground leading-relaxed">
                {compliance >= 90
                  ? 'Excellent - all deliveries meeting targets'
                  : compliance >= 70
                    ? 'Needs attention - some deliveries delayed'
                    : 'Critical - significant SLA breaches detected'}
              </p>
            </div>
          </div>

          {/* Priority Breakdown */}
          <div>
            <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-2">
              Compliance by Priority
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(['urgent', 'high', 'medium', 'low'] as const).map((priority) => {
                const data = metrics.byPriority[priority]
                if (!data) return null
                return (
                  <div key={priority} className="rounded-md border border-border bg-card/50 p-2">
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-1.5">
                        <span className={cn('h-2 w-2 rounded-full shrink-0', getPriorityColor(priority))} />
                        <span className="text-[10px] font-semibold text-foreground">
                          {getPriorityLabel(priority)}
                        </span>
                      </div>
                      <span className={cn('text-[10px] font-mono font-bold tabular-nums', getComplianceColor(data.compliance))}>
                        {Math.round(data.compliance)}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-secondary overflow-hidden">
                      <div
                        className={cn('h-full rounded-full transition-all duration-500', getComplianceBg(data.compliance))}
                        style={{ width: `${data.compliance}%` }}
                      />
                    </div>
                    <p className="text-[9px] text-muted-foreground/60 mt-1">
                      {data.met}/{data.total} met
                    </p>
                  </div>
                )
              })}
            </div>
          </div>

          {/* At-Risk Tasks */}
          {metrics.currentAtRisk.length > 0 && (
            <div>
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 flex items-center gap-1">
                <AlertTriangle className="h-3 w-3 text-red-400" />
                At Risk ({metrics.currentAtRisk.length})
              </p>
              <div className="space-y-1.5">
                {metrics.currentAtRisk.slice(0, 5).map((task) => {
                  const remaining = Math.max(0, task.threshold - task.elapsed)
                  const isBreach = task.percentUsed >= 100
                  return (
                    <div
                      key={task.taskId}
                      className={cn(
                        'rounded-md border p-2 transition-all',
                        isBreach
                          ? 'border-red-500/30 bg-red-500/5 animate-pulse'
                          : 'border-orange-500/20 bg-orange-500/5'
                      )}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-1.5">
                          <Clock className={cn('h-3 w-3', isBreach ? 'text-red-400' : 'text-orange-400')} />
                          <span className="text-[10px] font-semibold text-foreground truncate">
                            {TASK_TYPE_LABELS[task.taskType] || task.taskType}
                          </span>
                        </div>
                        <span className={cn(
                          'text-[9px] font-mono font-bold',
                          isBreach ? 'text-red-400' : 'text-orange-400'
                        )}>
                          {isBreach ? 'BREACHED' : formatSeconds(remaining) + ' left'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[9px] text-muted-foreground">
                          {task.robotName} -- {getPriorityLabel(task.priority)}
                        </span>
                        <span className={cn(
                          'text-[9px] font-mono tabular-nums',
                          isBreach ? 'text-red-400' : 'text-orange-400'
                        )}>
                          {Math.round(task.percentUsed)}% used
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Recent Breaches */}
          {metrics.breaches.length > 0 && (
            <div>
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 flex items-center gap-1">
                <XCircle className="h-3 w-3 text-red-400" />
                Recent Breaches ({metrics.breaches.length})
              </p>
              <div className="space-y-1">
                {metrics.breaches.slice(0, 5).map((breach) => (
                  <div
                    key={breach.taskId}
                    className="flex items-center gap-2 rounded-md border border-red-500/10 bg-card/50 p-2"
                  >
                    <XCircle className="h-3 w-3 text-red-400 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-[10px] font-semibold text-foreground truncate">
                        {TASK_TYPE_LABELS[breach.taskType] || breach.taskType}
                      </p>
                      <p className="text-[9px] text-muted-foreground">
                        {breach.robotName} -- {formatSeconds(breach.actualTime)} / {formatSeconds(breach.expectedTime)} target
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className={cn(
                        'inline-flex items-center px-1.5 py-0.5 rounded text-[8px] font-semibold uppercase border',
                        'bg-red-500/15 text-red-400 border-red-500/20'
                      )}>
                        {getPriorityLabel(breach.priority)}
                      </span>
                      <p className="text-[8px] text-muted-foreground/60 mt-0.5">
                        {relativeTime(breach.breachedAt)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Trend Chart */}
          {trendData.length >= 2 && (
            <div>
              <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1">
                <TrendingUp className="h-3 w-3" />
                Compliance Trend
              </p>
              <div className="h-32 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.3} />
                    <XAxis
                      dataKey="period"
                      tick={{ fontSize: 9, fill: 'hsl(var(--muted-foreground))' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fontSize: 9, fill: 'hsl(var(--muted-foreground))' }}
                      axisLine={false}
                      tickLine={false}
                      width={28}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'hsl(var(--card))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '6px',
                        fontSize: '11px',
                      }}
                      formatter={(value: number) => [`${Math.round(value)}%`, 'Compliance']}
                    />
                    <Line
                      type="monotone"
                      dataKey="compliance"
                      stroke="#a855f7"
                      strokeWidth={2}
                      dot={{ fill: '#a855f7', r: 3 }}
                      activeDot={{ r: 5, fill: '#a855f7' }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Healthy state */}
          {metrics.currentAtRisk.length === 0 && metrics.breaches.length === 0 && (
            <div className="flex flex-col items-center justify-center py-4 text-center">
              <CheckCircle2 className="h-6 w-6 text-green-400 mb-1.5" />
              <p className="text-xs text-muted-foreground">All tasks within SLA targets</p>
              <p className="text-[10px] text-muted-foreground/60 mt-0.5">No breaches or at-risk tasks</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
