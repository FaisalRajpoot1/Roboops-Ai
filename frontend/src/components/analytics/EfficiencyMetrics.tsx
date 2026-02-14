import { useMemo, useEffect, useState } from 'react'
import {
  TrendingUp,
  TrendingDown,
  Clock,
  CheckCircle,
  DollarSign,
  Activity,
  Package,
} from 'lucide-react'
import { LineChart, Line, ResponsiveContainer } from 'recharts'
import { cn } from '@/lib/utils'
import { formatPercentage, formatCurrency } from '@/utils/formatting'
import api from '@/services/api'

// ---------------------------------------------------------------------------
// Sparkline data helper
// ---------------------------------------------------------------------------
function randomSparkline(base: number, variance: number, length = 7) {
  return Array.from({ length }, (_, i) => ({
    i,
    v: base + (Math.random() * variance * 2 - variance) + (i * variance * 0.15),
  }))
}

// ---------------------------------------------------------------------------
// KPI card definition
// ---------------------------------------------------------------------------
interface KpiCardData {
  label: string
  value: string
  change: number
  comparison: string
  icon: typeof Package
  iconBg: string
  iconColor: string
  sparkline: { i: number; v: number }[]
  sparklineColor: string
}

export default function EfficiencyMetrics() {
  const [dashData, setDashData] = useState<Record<string, any> | null>(null)

  useEffect(() => {
    api.get('/analytics/dashboard')
      .then((res) => {
        const data = res.data?.data ?? res.data
        setDashData(data)
      })
      .catch(() => {
        // Silently fail, show fallback values
      })
  }, [])

  const cards: KpiCardData[] = useMemo(
    () => [
      {
        label: 'Deliveries Today',
        value: dashData?.deliveriesToday != null ? String(dashData.deliveriesToday) : '--',
        change: dashData?.deliveriesTodayChange ?? 0,
        comparison: 'vs yesterday',
        icon: Package,
        iconBg: 'bg-success/15',
        iconColor: 'text-success',
        sparkline: randomSparkline(dashData?.deliveriesToday ?? 35, 6),
        sparklineColor: '#22c55e',
      },
      {
        label: 'Avg Delivery Time',
        value: dashData?.avgDeliveryTime != null ? `${Number(dashData.avgDeliveryTime).toFixed(1)} min` : '--',
        change: dashData?.avgDeliveryTimeChange ?? 0,
        comparison: 'vs last week',
        icon: Clock,
        iconBg: 'bg-info/15',
        iconColor: 'text-info',
        sparkline: randomSparkline(4, 0.8).map((d) => ({ ...d, v: 7 - d.v })),
        sparklineColor: '#3b82f6',
      },
      {
        label: 'Success Rate',
        value: dashData?.successRate != null ? formatPercentage(dashData.successRate) : '--',
        change: dashData?.successRateChange ?? 0,
        comparison: 'vs last month',
        icon: CheckCircle,
        iconBg: 'bg-success/15',
        iconColor: 'text-success',
        sparkline: randomSparkline(dashData?.successRate ?? 94, 2),
        sparklineColor: '#22c55e',
      },
      {
        label: 'Cost Savings',
        value: dashData?.costSavings != null ? formatCurrency(dashData.costSavings) : '--',
        change: dashData?.costSavingsChange ?? 0,
        comparison: 'vs yesterday',
        icon: DollarSign,
        iconBg: 'bg-success/15',
        iconColor: 'text-success',
        sparkline: randomSparkline(dashData?.costSavings ?? 900, 150),
        sparklineColor: '#22c55e',
      },
      {
        label: 'Fleet Utilization',
        value: dashData?.fleetUtilization != null ? `${Number(dashData.fleetUtilization).toFixed(0)}%` : '--',
        change: dashData?.fleetUtilizationChange ?? 0,
        comparison: 'vs last week',
        icon: Activity,
        iconBg: 'bg-info/15',
        iconColor: 'text-info',
        sparkline: randomSparkline(dashData?.fleetUtilization ?? 70, 5),
        sparklineColor: '#3b82f6',
      },
      {
        label: 'Peak Hour',
        value: dashData?.peakHour ?? '--',
        change: 0,
        comparison: 'same as last week',
        icon: Clock,
        iconBg: 'bg-warning/15',
        iconColor: 'text-warning',
        sparkline: randomSparkline(10, 3),
        sparklineColor: '#eab308',
      },
    ],
    [dashData]
  )

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {cards.map((card) => {
        const isPositive = card.change > 0
        const isNeutral = card.change === 0
        // For "Avg Delivery Time" a decrease is good
        const isGood =
          card.label === 'Avg Delivery Time' ? card.change < 0 : card.change > 0

        return (
          <div
            key={card.label}
            className="group relative overflow-hidden rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/30"
          >
            <div className="flex items-start justify-between">
              {/* Left: icon + text */}
              <div className="flex items-start gap-3.5">
                <div
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg',
                    card.iconBg
                  )}
                >
                  <card.icon className={cn('h-5 w-5', card.iconColor)} />
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground">
                    {card.label}
                  </p>
                  <p className="mt-1 text-2xl font-bold text-foreground">
                    {card.value}
                  </p>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    {!isNeutral && (
                      <>
                        {isPositive ? (
                          <TrendingUp
                            className={cn(
                              'h-3.5 w-3.5',
                              isGood ? 'text-success' : 'text-destructive'
                            )}
                          />
                        ) : (
                          <TrendingDown
                            className={cn(
                              'h-3.5 w-3.5',
                              isGood ? 'text-success' : 'text-destructive'
                            )}
                          />
                        )}
                        <span
                          className={cn(
                            'text-xs font-semibold',
                            isGood ? 'text-success' : 'text-destructive'
                          )}
                        >
                          {isPositive ? '+' : ''}
                          {card.change}%
                        </span>
                      </>
                    )}
                    <span className="text-xs text-muted-foreground">
                      {card.comparison}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right: sparkline */}
              <div className="h-10 w-20">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={card.sparkline}>
                    <Line
                      type="monotone"
                      dataKey="v"
                      stroke={card.sparklineColor}
                      strokeWidth={1.5}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
