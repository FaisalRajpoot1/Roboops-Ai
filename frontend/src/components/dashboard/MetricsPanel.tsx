import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import api from '@/services/api'
import {
  TrendingUp,
  DollarSign,
  Activity,
  Clock,
  ArrowUpRight,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

interface Metric {
  label: string
  value: string
  icon: LucideIcon
  iconColor: string
  iconBg: string
  trend: number
  comparison: string
}

export default function MetricsPanel() {
  const [dashboardStats, setDashboardStats] = useState<Record<string, any> | null>(null)

  useEffect(() => {
    api.get('/analytics/dashboard')
      .then((res) => {
        const data = res.data?.data ?? res.data
        setDashboardStats(data)
      })
      .catch(() => {
        // Silently fail - show defaults
      })
  }, [])

  const metrics: Metric[] = [
    {
      label: 'Success Rate',
      value: dashboardStats?.successRate != null
        ? `${Number(dashboardStats.successRate).toFixed(1)}%`
        : '--',
      icon: TrendingUp,
      iconColor: 'text-green-400',
      iconBg: 'bg-green-500/10',
      trend: dashboardStats?.successRateChange ?? 0,
      comparison: 'vs last month',
    },
    {
      label: 'Cost Savings',
      value: dashboardStats?.costSavings != null
        ? `$${Number(dashboardStats.costSavings).toLocaleString()}`
        : '--',
      icon: DollarSign,
      iconColor: 'text-emerald-400',
      iconBg: 'bg-emerald-500/10',
      trend: dashboardStats?.costSavingsChange ?? 0,
      comparison: 'today',
    },
    {
      label: 'Fleet Utilization',
      value: dashboardStats?.fleetUtilization != null
        ? `${Number(dashboardStats.fleetUtilization).toFixed(0)}%`
        : '--',
      icon: Activity,
      iconColor: 'text-blue-400',
      iconBg: 'bg-blue-500/10',
      trend: dashboardStats?.fleetUtilizationChange ?? 0,
      comparison: 'vs last week',
    },
    {
      label: 'Peak Hour',
      value: dashboardStats?.peakHour ?? '--',
      icon: Clock,
      iconColor: 'text-yellow-400',
      iconBg: 'bg-yellow-500/10',
      trend: 0,
      comparison: dashboardStats?.peakHourDeliveries
        ? `${dashboardStats.peakHourDeliveries} deliveries`
        : '',
    },
  ]

  return (
    <div className="rounded-lg border border-border bg-card animate-slide-up" style={{ animationDelay: '150ms' }}>
      {/* Header */}
      <div className="px-4 py-3 border-b border-border">
        <h3 className="text-sm font-semibold text-foreground">Key Metrics</h3>
      </div>

      {/* Metrics grid */}
      <div className="grid grid-cols-2 divide-x divide-y divide-border">
        {metrics.map((metric) => (
          <div
            key={metric.label}
            className="px-4 py-3.5 transition-all duration-200 hover:bg-secondary/20"
          >
            <div className="flex items-center gap-2 mb-2">
              <div
                className={cn(
                  'flex items-center justify-center h-7 w-7 rounded-md',
                  metric.iconBg
                )}
              >
                <metric.icon className={cn('h-3.5 w-3.5', metric.iconColor)} />
              </div>
              <span className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">
                {metric.label}
              </span>
            </div>

            <p className="text-lg font-bold text-foreground mb-1">{metric.value}</p>

            <div className="flex items-center gap-1">
              {metric.trend > 0 ? (
                <>
                  <ArrowUpRight className="h-3 w-3 text-green-400" />
                  <span className="text-[10px] font-medium text-green-400">
                    +{metric.trend}%
                  </span>
                </>
              ) : null}
              <span className="text-[10px] text-muted-foreground">{metric.comparison}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
