import { useMemo, useEffect, useState } from 'react'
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
import { TrendingUp, TrendingDown, Minus } from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'

// ---------------------------------------------------------------------------
// Custom dark tooltip
// ---------------------------------------------------------------------------
interface CustomTooltipProps {
  active?: boolean
  payload?: Array<{ name: string; value: number; color: string }>
  label?: string
}

function DarkTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 shadow-xl">
      {label && <p className="mb-1 text-xs text-muted-foreground">{label}</p>}
      {payload.map((entry, i) => (
        <p key={i} className="text-sm font-medium" style={{ color: entry.color }}>
          {entry.name}: {entry.value} tasks
        </p>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Mock data
// ---------------------------------------------------------------------------
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function generateComparisonData() {
  return DAYS.map((day) => {
    const isWeekend = day === 'Sat' || day === 'Sun'
    const thisBase = isWeekend ? 20 : 55
    const lastBase = isWeekend ? 18 : 50
    return {
      day,
      thisWeek: Math.round(thisBase + Math.random() * 15),
      lastWeek: Math.round(lastBase + Math.random() * 15),
    }
  })
}

interface SummaryRow {
  label: string
  thisWeek: string
  lastWeek: string
  change: number
  unit: string
}

function computeSummary(
  data: { day: string; thisWeek: number; lastWeek: number }[],
  dashData?: Record<string, any> | null
): SummaryRow[] {
  const totalThis = data.reduce((s, d) => s + d.thisWeek, 0)
  const totalLast = data.reduce((s, d) => s + d.lastWeek, 0)
  const totalChange = totalLast > 0 ? ((totalThis - totalLast) / totalLast) * 100 : 0

  const avgTime = dashData?.avgDeliveryTime != null ? `${Number(dashData.avgDeliveryTime).toFixed(1)} min` : '3.2 min'
  const avgTimeChange = dashData?.avgDeliveryTimeChange ?? -15.8

  const successRate = dashData?.successRate != null ? `${Number(dashData.successRate).toFixed(1)}%` : '96.8%'
  const successRateChange = dashData?.successRateChange ?? 2.8

  return [
    {
      label: 'Total Tasks',
      thisWeek: `${totalThis}`,
      lastWeek: `${totalLast}`,
      change: parseFloat(totalChange.toFixed(1)),
      unit: '',
    },
    {
      label: 'Avg Time',
      thisWeek: avgTime,
      lastWeek: '--',
      change: parseFloat(Number(avgTimeChange).toFixed(1)),
      unit: '',
    },
    {
      label: 'Success Rate',
      thisWeek: successRate,
      lastWeek: '--',
      change: parseFloat(Number(successRateChange).toFixed(1)),
      unit: '',
    },
  ]
}

// ---------------------------------------------------------------------------
// Axis / grid styles
// ---------------------------------------------------------------------------
const gridStyle = { stroke: '#1e293b', strokeDasharray: '3 3' }
const axisTickStyle = { fill: '#94a3b8', fontSize: 11 }
const axisLineStyle = { stroke: '#1e293b' }

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
function deriveComparisonFromTasks(tasks: any[]): { day: string; thisWeek: number; lastWeek: number }[] | null {
  if (!tasks || tasks.length === 0) return null

  const now = new Date()
  const todayDayOfWeek = now.getDay() // 0=Sun
  // Start of this week (Monday)
  const thisWeekStart = new Date(now)
  thisWeekStart.setDate(now.getDate() - ((todayDayOfWeek + 6) % 7))
  thisWeekStart.setHours(0, 0, 0, 0)

  const lastWeekStart = new Date(thisWeekStart)
  lastWeekStart.setDate(lastWeekStart.getDate() - 7)

  const thisWeekCounts: Record<string, number> = {}
  const lastWeekCounts: Record<string, number> = {}

  for (const task of tasks) {
    const ts = task.completedAt || task.createdAt
    if (!ts) continue
    const date = new Date(ts)
    const dayIdx = date.getDay()
    const dayMap = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    const day = dayMap[dayIdx]

    if (date >= thisWeekStart) {
      thisWeekCounts[day] = (thisWeekCounts[day] || 0) + 1
    } else if (date >= lastWeekStart && date < thisWeekStart) {
      lastWeekCounts[day] = (lastWeekCounts[day] || 0) + 1
    }
  }

  const result = DAYS.map((day) => ({
    day,
    thisWeek: thisWeekCounts[day] || 0,
    lastWeek: lastWeekCounts[day] || 0,
  }))

  const totalThisWeek = result.reduce((s, d) => s + d.thisWeek, 0)
  const totalLastWeek = result.reduce((s, d) => s + d.lastWeek, 0)
  return (totalThisWeek > 0 || totalLastWeek > 0) ? result : null
}

export default function ComparisonCharts() {
  const [apiData, setApiData] = useState<{ day: string; thisWeek: number; lastWeek: number }[] | null>(null)
  const [dashData, setDashData] = useState<Record<string, any> | null>(null)

  useEffect(() => {
    api.get('/tasks', { params: { limit: 500 } })
      .then((res) => {
        const tasks = res.data?.data ?? res.data
        if (Array.isArray(tasks)) {
          const derived = deriveComparisonFromTasks(tasks)
          if (derived) setApiData(derived)
        }
      })
      .catch(() => {
        // Silently fail, use generated data
      })

    api.get('/analytics/dashboard')
      .then((res) => {
        const data = res.data?.data ?? res.data
        if (data) setDashData(data)
      })
      .catch(() => {
        // Silently fail
      })
  }, [])

  const data = useMemo(() => apiData || generateComparisonData(), [apiData])
  const summary = useMemo(() => computeSummary(data, dashData), [data, dashData])

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <h3 className="mb-4 text-sm font-semibold text-foreground">
        Week-over-Week Comparison
      </h3>

      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={data} barGap={4}>
          <CartesianGrid {...gridStyle} />
          <XAxis
            dataKey="day"
            tick={axisTickStyle}
            axisLine={axisLineStyle}
            tickLine={false}
          />
          <YAxis
            tick={axisTickStyle}
            axisLine={axisLineStyle}
            tickLine={false}
          />
          <Tooltip content={<DarkTooltip />} />
          <Legend
            iconType="circle"
            iconSize={8}
            wrapperStyle={{ fontSize: 11, color: '#94a3b8' }}
          />
          <Bar
            dataKey="thisWeek"
            name="This Week"
            fill="#3b82f6"
            radius={[3, 3, 0, 0]}
          />
          <Bar
            dataKey="lastWeek"
            name="Last Week"
            fill="#4b5563"
            radius={[3, 3, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>

      {/* Summary row */}
      <div className="mt-4 grid grid-cols-3 gap-3 border-t border-border pt-4">
        {summary.map((row) => {
          const isPositive = row.change > 0
          const isNeutral = row.change === 0
          // For "Avg Time" a decrease is good
          const isGood =
            row.label === 'Avg Time' ? row.change < 0 : row.change > 0

          return (
            <div key={row.label} className="text-center">
              <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                {row.label}
              </p>
              <div className="mt-1 flex items-center justify-center gap-2">
                <span className="text-sm font-bold text-foreground">
                  {row.thisWeek}
                </span>
                <span className="text-xs text-muted-foreground">
                  vs {row.lastWeek}
                </span>
              </div>
              <div className="mt-0.5 flex items-center justify-center gap-1">
                {isNeutral ? (
                  <Minus className="h-3 w-3 text-muted-foreground" />
                ) : isPositive ? (
                  <TrendingUp
                    className={cn(
                      'h-3 w-3',
                      isGood ? 'text-success' : 'text-destructive'
                    )}
                  />
                ) : (
                  <TrendingDown
                    className={cn(
                      'h-3 w-3',
                      isGood ? 'text-success' : 'text-destructive'
                    )}
                  />
                )}
                <span
                  className={cn(
                    'text-[11px] font-semibold',
                    isNeutral
                      ? 'text-muted-foreground'
                      : isGood
                        ? 'text-success'
                        : 'text-destructive'
                  )}
                >
                  {isPositive ? '+' : ''}
                  {row.change}%
                </span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
