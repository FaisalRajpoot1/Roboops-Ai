import { useState, useEffect, useCallback, useRef } from 'react'
import {
  TrendingUp,
  AlertTriangle,
  Lightbulb,
  Target,
  RefreshCw,
  Sparkles,
  Loader2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'

interface Insight {
  id: string
  type: 'trend' | 'alert' | 'tip' | 'goal'
  title: string
  description: string
  confidence: number
  category: 'Performance' | 'Efficiency' | 'Safety' | 'Optimization'
  recommendation: string
}

const TYPE_CONFIG: Record<string, { icon: typeof TrendingUp; color: string; bg: string; border: string }> = {
  trend: {
    icon: TrendingUp,
    color: 'text-blue-400',
    bg: 'bg-blue-500/10',
    border: 'border-blue-500/25',
  },
  alert: {
    icon: AlertTriangle,
    color: 'text-red-400',
    bg: 'bg-red-500/10',
    border: 'border-red-500/25',
  },
  tip: {
    icon: Lightbulb,
    color: 'text-yellow-400',
    bg: 'bg-yellow-500/10',
    border: 'border-yellow-500/25',
  },
  goal: {
    icon: Target,
    color: 'text-green-400',
    bg: 'bg-green-500/10',
    border: 'border-green-500/25',
  },
}

const CATEGORY_COLORS: Record<string, string> = {
  Performance: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  Efficiency: 'bg-green-500/15 text-green-400 border-green-500/30',
  Safety: 'bg-red-500/15 text-red-400 border-red-500/30',
  Optimization: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
}

export default function AIInsights() {
  const [insights, setInsights] = useState<Insight[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const fetchInsights = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true)
    else setLoading(true)

    try {
      const res = await api.get('/analytics/insights')
      const data = res.data?.data ?? res.data
      if (Array.isArray(data)) {
        setInsights(data)
        setLastUpdated(new Date())
      }
    } catch (err) {
      console.error('Failed to fetch insights:', err)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    fetchInsights()

    // Auto-refresh every 60 seconds
    intervalRef.current = setInterval(() => {
      fetchInsights(true)
    }, 60000)

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
    }
  }, [fetchInsights])

  const handleRefresh = () => {
    fetchInsights(true)
  }

  return (
    <div className="rounded-xl border border-border bg-card p-5 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-purple-500/20 to-blue-500/20 border border-purple-500/20 flex items-center justify-center">
            <Sparkles className="h-4.5 w-4.5 text-purple-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold text-foreground">AI Fleet Insights</h3>
              <span className="rounded-full bg-purple-500/10 px-2 py-0.5 text-[10px] font-medium text-purple-400 border border-purple-500/20">AI</span>
            </div>
            <p className="text-xs text-muted-foreground">
              {lastUpdated ? `Updated ${lastUpdated.toLocaleTimeString()} ` : 'Analyzing fleet data...'}
              {insights.length > 0 && `| ${insights.length} insight${insights.length !== 1 ? 's' : ''}`}
            </p>
          </div>
        </div>
        <button
          onClick={handleRefresh}
          disabled={refreshing}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-secondary text-foreground border border-border hover:bg-secondary/80 transition-all duration-200 disabled:opacity-50"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
          Refresh
        </button>
      </div>

      {/* Loading Skeletons */}
      {loading && (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="p-4 rounded-lg border border-border space-y-3">
              <div className="flex items-center gap-3">
                <div className="h-8 w-8 rounded-lg animate-skeleton" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-48 animate-skeleton rounded" />
                  <div className="h-2.5 w-32 animate-skeleton rounded" />
                </div>
                <div className="h-5 w-20 rounded-full animate-skeleton" />
              </div>
              <div className="h-2 w-full animate-skeleton rounded-full" />
              <div className="h-3 w-3/4 animate-skeleton rounded" />
            </div>
          ))}
        </div>
      )}

      {/* Insights Grid */}
      {!loading && insights.length === 0 && (
        <div className="text-center py-8">
          <Sparkles className="h-8 w-8 mx-auto mb-2 text-muted-foreground/30" />
          <p className="text-sm text-muted-foreground">No insights available yet</p>
          <p className="text-xs text-muted-foreground/60 mt-1">AI is analyzing fleet data...</p>
        </div>
      )}

      {!loading && insights.length > 0 && (
        <div className="space-y-3">
          {insights.map((insight) => {
            const typeConfig = TYPE_CONFIG[insight.type] || TYPE_CONFIG.tip
            const TypeIcon = typeConfig.icon
            const categoryColor = CATEGORY_COLORS[insight.category] || CATEGORY_COLORS.Performance

            return (
              <div
                key={insight.id}
                className={cn(
                  'p-4 rounded-lg border transition-all duration-300 hover:shadow-md',
                  typeConfig.border,
                  typeConfig.bg
                )}
              >
                {/* Insight Header */}
                <div className="flex items-start gap-3 mb-2.5">
                  <div className={cn('h-8 w-8 rounded-lg flex items-center justify-center shrink-0', typeConfig.bg, 'border', typeConfig.border)}>
                    <TypeIcon className={cn('h-4 w-4', typeConfig.color)} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-sm font-semibold text-foreground">{insight.title}</h4>
                      <span className={cn('px-1.5 py-0.5 text-[10px] font-medium rounded border', categoryColor)}>
                        {insight.category}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{insight.description}</p>
                  </div>
                </div>

                {/* Confidence Bar */}
                <div className="flex items-center gap-2 mb-2.5">
                  <span className="text-[10px] text-muted-foreground font-medium shrink-0">Confidence</span>
                  <div className="flex-1 h-1.5 bg-secondary rounded-full overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-500',
                        insight.confidence >= 0.9 ? 'bg-green-500' :
                        insight.confidence >= 0.7 ? 'bg-blue-500' :
                        'bg-yellow-500'
                      )}
                      style={{ width: `${insight.confidence * 100}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-muted-foreground font-mono shrink-0">
                    {Math.round(insight.confidence * 100)}%
                  </span>
                </div>

                {/* Recommendation */}
                <div className="flex items-start gap-1.5 p-2 rounded-md bg-secondary/40 border border-border">
                  <Lightbulb className="h-3 w-3 text-yellow-400 shrink-0 mt-0.5" />
                  <span className="text-[11px] text-foreground leading-relaxed">{insight.recommendation}</span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Auto-refresh indicator */}
      {!loading && insights.length > 0 && (
        <div className="mt-3 flex items-center justify-center gap-1.5">
          <div className="h-1.5 w-1.5 rounded-full bg-green-500/50 animate-pulse" />
          <span className="text-[10px] text-muted-foreground/50">Auto-refreshes every 60 seconds</span>
        </div>
      )}
    </div>
  )
}
