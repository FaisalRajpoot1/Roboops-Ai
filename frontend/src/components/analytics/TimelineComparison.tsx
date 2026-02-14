import { useState } from 'react'
import {
  GitCompare,
  ArrowUp,
  ArrowDown,
  Minus,
  Loader2,
  Trophy,
} from 'lucide-react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'
import { cn } from '@/lib/utils'
import api from '@/services/api'

// ── Types ─────────────────────────────────────────────────────────────────

interface PeriodStats {
  label: string
  tasksCompleted: number
  avgDeliveryTime: number
  successRate: number
  fleetUtilization: number
  alertsCount: number
  avgBattery: number
}

interface ChangeEntry {
  metric: string
  value: number
  direction: 'up' | 'down' | 'neutral'
}

interface ComparisonData {
  period1: PeriodStats
  period2: PeriodStats
  changes: ChangeEntry[]
}

// ── Constants ─────────────────────────────────────────────────────────────

const PERIOD_OPTIONS = [
  { value: 'last_hour', label: 'Last Hour' },
  { value: 'last_4h', label: 'Last 4h' },
  { value: 'last_8h', label: 'Last 8h' },
  { value: 'last_24h', label: 'Last 24h' },
] as const

// Metrics where lower is better
const LOWER_IS_BETTER = new Set(['Avg Delivery Time', 'Alerts'])

// ── Component ─────────────────────────────────────────────────────────────

export default function TimelineComparison() {
  const [periodA, setPeriodA] = useState('last_hour')
  const [periodB, setPeriodB] = useState('last_24h')
  const [data, setData] = useState<ComparisonData | null>(null)
  const [loading, setLoading] = useState(false)

  const compare = async () => {
    setLoading(true)
    try {
      const res = await api.get('/analytics/timeline-comparison', {
        params: { period1: periodA, period2: periodB },
      })
      const result = res.data?.data ?? res.data
      setData(result)
    } catch (err) {
      console.error('Failed to fetch timeline comparison:', err)
    } finally {
      setLoading(false)
    }
  }

  const metrics: Array<{ key: keyof PeriodStats; label: string; unit: string; format?: (v: number) => string }> = [
    { key: 'tasksCompleted', label: 'Tasks Completed', unit: '', format: (v) => String(v) },
    { key: 'avgDeliveryTime', label: 'Avg Delivery Time', unit: 'min', format: (v) => `${v} min` },
    { key: 'successRate', label: 'Success Rate', unit: '%', format: (v) => `${v}%` },
    { key: 'fleetUtilization', label: 'Fleet Utilization', unit: '%', format: (v) => `${v}%` },
    { key: 'alertsCount', label: 'Alerts', unit: '', format: (v) => String(v) },
    { key: 'avgBattery', label: 'Avg Battery', unit: '%', format: (v) => `${v}%` },
  ]

  const getWinner = (key: keyof PeriodStats, p1Val: number, p2Val: number): 'A' | 'B' | 'tie' => {
    const lowerBetter = LOWER_IS_BETTER.has(
      metrics.find((m) => m.key === key)?.label ?? ''
    )
    if (Math.abs(p1Val - p2Val) < 0.01) return 'tie'
    if (lowerBetter) return p1Val < p2Val ? 'A' : 'B'
    return p1Val > p2Val ? 'A' : 'B'
  }

  const chartData = data
    ? metrics.map((m) => ({
        name: m.label,
        'Period A': data.period1[m.key] as number,
        'Period B': data.period2[m.key] as number,
      }))
    : []

  // Count overall wins
  let winsA = 0
  let winsB = 0
  if (data) {
    for (const m of metrics) {
      const w = getWinner(m.key, data.period1[m.key] as number, data.period2[m.key] as number)
      if (w === 'A') winsA++
      if (w === 'B') winsB++
    }
  }

  return (
    <div className="rounded-xl border border-border bg-card p-5 animate-fade-in">
      {/* Header */}
      <div className="flex items-center gap-2.5 mb-5">
        <div className="h-9 w-9 rounded-lg bg-violet-500/10 border border-violet-500/20 flex items-center justify-center">
          <GitCompare className="h-4.5 w-4.5 text-violet-400" />
        </div>
        <div>
          <h3 className="text-base font-semibold text-foreground">Fleet Comparison Timeline</h3>
          <p className="text-xs text-muted-foreground">Compare fleet performance across two time periods</p>
        </div>
      </div>

      {/* Period Selectors */}
      <div className="flex flex-wrap items-end gap-3 mb-5">
        <div className="flex-1 min-w-[140px]">
          <label className="text-xs font-medium text-muted-foreground mb-1 block">Period A</label>
          <select
            value={periodA}
            onChange={(e) => setPeriodA(e.target.value)}
            className="w-full rounded-lg border border-border bg-secondary/30 px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-violet-500/40"
          >
            {PERIOD_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center pb-2">
          <span className="text-xs text-muted-foreground font-medium">vs</span>
        </div>
        <div className="flex-1 min-w-[140px]">
          <label className="text-xs font-medium text-muted-foreground mb-1 block">Period B</label>
          <select
            value={periodB}
            onChange={(e) => setPeriodB(e.target.value)}
            className="w-full rounded-lg border border-border bg-secondary/30 px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-violet-500/40"
          >
            {PERIOD_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>
        <button
          onClick={compare}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 text-sm font-medium bg-violet-500/15 text-violet-400 border border-violet-500/25 rounded-lg hover:bg-violet-500/25 transition-all duration-200 disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <GitCompare className="h-4 w-4" />}
          Compare
        </button>
      </div>

      {/* Results */}
      {!data && !loading && (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <GitCompare className="h-10 w-10 text-muted-foreground/20 mb-3" />
          <p className="text-sm text-muted-foreground">Select two periods and click Compare</p>
          <p className="text-xs text-muted-foreground/60 mt-1">See side-by-side fleet performance metrics</p>
        </div>
      )}

      {loading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
          <span className="ml-2 text-sm text-muted-foreground">Comparing periods...</span>
        </div>
      )}

      {data && !loading && (
        <div className="space-y-5">
          {/* Overall winner */}
          {(winsA !== winsB) && (
            <div className={cn(
              'flex items-center gap-2 px-3 py-2 rounded-lg border',
              winsA > winsB
                ? 'bg-violet-500/5 border-violet-500/20'
                : 'bg-blue-500/5 border-blue-500/20'
            )}>
              <Trophy className={cn('h-4 w-4', winsA > winsB ? 'text-violet-400' : 'text-blue-400')} />
              <span className="text-xs font-medium text-foreground">
                {winsA > winsB ? data.period1.label : data.period2.label} wins overall ({Math.max(winsA, winsB)}/{metrics.length} metrics)
              </span>
            </div>
          )}

          {/* Side-by-side metrics */}
          <div className="space-y-2">
            {metrics.map((m, idx) => {
              const p1Val = data.period1[m.key] as number
              const p2Val = data.period2[m.key] as number
              const change = data.changes[idx]
              const winner = getWinner(m.key, p1Val, p2Val)

              const isImprovement = LOWER_IS_BETTER.has(m.label)
                ? change.direction === 'down'
                : change.direction === 'up'
              const isDecline = LOWER_IS_BETTER.has(m.label)
                ? change.direction === 'up'
                : change.direction === 'down'

              return (
                <div key={m.key} className="flex items-center gap-2 p-2.5 rounded-lg border border-border bg-secondary/20">
                  {/* Period A */}
                  <div className="flex-1 text-center">
                    <div className="flex items-center justify-center gap-1">
                      {winner === 'A' && <Trophy className="h-3 w-3 text-yellow-400" />}
                      <span className="text-sm font-bold text-foreground">{m.format ? m.format(p1Val) : p1Val}</span>
                    </div>
                  </div>

                  {/* Change indicator */}
                  <div className="flex flex-col items-center min-w-[80px]">
                    <span className="text-[10px] font-medium text-muted-foreground mb-0.5">{m.label}</span>
                    <div className={cn(
                      'flex items-center gap-0.5',
                      change.direction === 'neutral' ? 'text-muted-foreground' : isImprovement ? 'text-green-400' : isDecline ? 'text-red-400' : 'text-muted-foreground'
                    )}>
                      {change.direction === 'up' && <ArrowUp className="h-3 w-3" />}
                      {change.direction === 'down' && <ArrowDown className="h-3 w-3" />}
                      {change.direction === 'neutral' && <Minus className="h-3 w-3" />}
                      <span className="text-[11px] font-semibold">{change.value.toFixed(1)}%</span>
                    </div>
                  </div>

                  {/* Period B */}
                  <div className="flex-1 text-center">
                    <div className="flex items-center justify-center gap-1">
                      {winner === 'B' && <Trophy className="h-3 w-3 text-yellow-400" />}
                      <span className="text-sm font-bold text-foreground">{m.format ? m.format(p2Val) : p2Val}</span>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Labels for columns */}
          <div className="flex items-center text-[10px] font-medium text-muted-foreground uppercase tracking-wide">
            <div className="flex-1 text-center">{data.period1.label}</div>
            <div className="min-w-[80px] text-center">Change</div>
            <div className="flex-1 text-center">{data.period2.label}</div>
          </div>

          {/* Bar Chart */}
          <div className="h-56 mt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.3} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 9 }}
                  tickLine={false}
                  axisLine={false}
                  interval={0}
                  angle={-20}
                  textAnchor="end"
                  height={50}
                />
                <YAxis
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar dataKey="Period A" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Period B" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  )
}
