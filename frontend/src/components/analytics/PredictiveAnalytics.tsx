import { useState, useEffect, useCallback } from 'react'
import {
  Brain,
  Battery,
  AlertTriangle,
  Wrench,
  TrendingUp,
  RefreshCw,
  Loader2,
  Gauge,
} from 'lucide-react'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts'
import api from '@/services/api'

interface BatteryPrediction {
  robotId: string
  robotName: string
  currentBattery: number
  predictedDepletion: string
  hoursRemaining: number
}

interface FailureProbability {
  robotId: string
  robotName: string
  probability: number
  reason: string
}

interface MaintenanceWindow {
  robotId: string
  robotName: string
  suggestedTime: string
  reason: string
  urgency: 'low' | 'medium' | 'high'
}

interface Predictions {
  batteryPredictions: BatteryPrediction[]
  queueOverflowRisk: number
  failureProbabilities: FailureProbability[]
  maintenanceWindows: MaintenanceWindow[]
  summary: string
}

const URGENCY_STYLES = {
  low: 'bg-green-500/10 text-green-400 border-green-500/20',
  medium: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
  high: 'bg-red-500/10 text-red-400 border-red-500/20',
}

export default function PredictiveAnalytics() {
  const [predictions, setPredictions] = useState<Predictions | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchPredictions = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.get('/analytics/predictions')
      const data = res.data?.data ?? res.data
      setPredictions(data)
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load predictions')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchPredictions()
  }, [fetchPredictions])

  // Generate chart data for battery timeline
  const batteryChartData = predictions?.batteryPredictions.map(bp => {
    const points = []
    const drain = bp.currentBattery > 0 ? bp.currentBattery / Math.max(bp.hoursRemaining, 0.1) : 0
    for (let h = 0; h <= Math.min(bp.hoursRemaining + 1, 12); h++) {
      points.push({
        hour: `+${h}h`,
        [bp.robotName]: Math.max(0, Math.round(bp.currentBattery - drain * h)),
      })
    }
    return points
  })

  // Merge battery chart data
  const mergedBatteryData: Record<string, any>[] = []
  if (batteryChartData && batteryChartData.length > 0) {
    const maxLen = Math.max(...batteryChartData.map(d => d.length))
    for (let i = 0; i < maxLen; i++) {
      const point: Record<string, any> = { hour: `+${i}h` }
      batteryChartData.forEach(robotData => {
        if (robotData[i]) {
          Object.keys(robotData[i]).forEach(key => {
            if (key !== 'hour') point[key] = robotData[i][key]
          })
        }
      })
      mergedBatteryData.push(point)
    }
  }

  const robotColors = ['#3b82f6', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6']

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center h-10 w-10 rounded-lg bg-purple-500/15 text-purple-400">
            <Brain className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-foreground">Predictive Analytics</h2>
            <p className="text-xs text-muted-foreground">AI-powered fleet predictions using Gemini</p>
          </div>
        </div>
        <button
          onClick={fetchPredictions}
          disabled={loading}
          className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-secondary border border-border text-sm text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Summary */}
      {predictions?.summary && (
        <div className="bg-purple-500/5 border border-purple-500/20 rounded-lg p-4">
          <div className="flex items-start gap-2">
            <TrendingUp className="h-4 w-4 text-purple-400 mt-0.5 shrink-0" />
            <p className="text-sm text-foreground">{predictions.summary}</p>
          </div>
        </div>
      )}

      {loading && !predictions ? (
        <div className="flex items-center justify-center py-12">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 text-primary animate-spin" />
            <p className="text-sm text-muted-foreground">Generating predictions with Gemini AI...</p>
          </div>
        </div>
      ) : error ? (
        <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4 text-center">
          <p className="text-sm text-red-400">{error}</p>
        </div>
      ) : predictions ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Battery Depletion Timeline */}
          <div className="bg-card rounded-lg border border-border p-4">
            <div className="flex items-center gap-2 mb-4">
              <Battery className="h-4 w-4 text-blue-400" />
              <span className="text-sm font-semibold text-foreground">Battery Depletion Timeline</span>
            </div>
            {mergedBatteryData.length > 0 ? (
              <div className="h-[200px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={mergedBatteryData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis
                      dataKey="hour"
                      tick={{ fill: '#94a3b8', fontSize: 11 }}
                      axisLine={{ stroke: '#1e293b' }}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      tick={{ fill: '#94a3b8', fontSize: 11 }}
                      axisLine={{ stroke: '#1e293b' }}
                      tickLine={false}
                      width={35}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#111827',
                        border: '1px solid #1e293b',
                        borderRadius: '8px',
                        color: '#f8fafc',
                        fontSize: '12px',
                      }}
                      formatter={(value: number | undefined) => [`${value ?? 0}%`, '']}
                    />
                    {predictions.batteryPredictions.map((bp, i) => (
                      <Line
                        key={bp.robotId}
                        type="monotone"
                        dataKey={bp.robotName}
                        stroke={robotColors[i % robotColors.length]}
                        strokeWidth={2}
                        dot={false}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground text-center py-8">No battery data available</p>
            )}
            {/* Legend */}
            <div className="flex items-center gap-4 mt-3 flex-wrap">
              {predictions.batteryPredictions.map((bp, i) => (
                <div key={bp.robotId} className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: robotColors[i % robotColors.length] }} />
                  <span className="text-xs text-muted-foreground">{bp.robotName}: {bp.hoursRemaining}h left</span>
                </div>
              ))}
            </div>
          </div>

          {/* Queue Overflow Risk */}
          <div className="bg-card rounded-lg border border-border p-4">
            <div className="flex items-center gap-2 mb-4">
              <Gauge className="h-4 w-4 text-orange-400" />
              <span className="text-sm font-semibold text-foreground">Queue Overflow Risk</span>
            </div>
            <div className="flex items-center justify-center py-6">
              <div className="relative w-36 h-36">
                <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
                  <circle cx="60" cy="60" r="50" stroke="#1e293b" strokeWidth="10" fill="none" />
                  <circle
                    cx="60" cy="60" r="50"
                    stroke={predictions.queueOverflowRisk > 70 ? '#ef4444' : predictions.queueOverflowRisk > 40 ? '#f59e0b' : '#22c55e'}
                    strokeWidth="10"
                    fill="none"
                    strokeDasharray={`${predictions.queueOverflowRisk * 3.14} ${314 - predictions.queueOverflowRisk * 3.14}`}
                    strokeLinecap="round"
                    className="transition-all duration-1000"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className={`text-3xl font-bold tabular-nums ${
                    predictions.queueOverflowRisk > 70 ? 'text-red-400' :
                    predictions.queueOverflowRisk > 40 ? 'text-yellow-400' : 'text-green-400'
                  }`}>
                    {predictions.queueOverflowRisk}%
                  </span>
                  <span className="text-[10px] text-muted-foreground uppercase tracking-wider">Risk</span>
                </div>
              </div>
            </div>
            <p className="text-xs text-muted-foreground text-center">
              {predictions.queueOverflowRisk > 70 ? 'High risk of task queue overflow. Deploy additional robots.' :
               predictions.queueOverflowRisk > 40 ? 'Moderate risk. Monitor queue closely during peak hours.' :
               'Queue capacity is healthy. Current fleet can handle expected load.'}
            </p>
          </div>

          {/* Failure Probability Cards */}
          <div className="bg-card rounded-lg border border-border p-4">
            <div className="flex items-center gap-2 mb-4">
              <AlertTriangle className="h-4 w-4 text-red-400" />
              <span className="text-sm font-semibold text-foreground">Failure Probability</span>
            </div>
            <div className="space-y-3">
              {predictions.failureProbabilities.map(fp => (
                <div key={fp.robotId} className="bg-secondary/50 rounded-lg p-3 border border-border">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-sm font-medium text-foreground">{fp.robotName}</span>
                    <span className={`text-sm font-bold tabular-nums ${
                      fp.probability > 50 ? 'text-red-400' : fp.probability > 25 ? 'text-yellow-400' : 'text-green-400'
                    }`}>
                      {fp.probability}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-secondary overflow-hidden mb-1.5">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ${
                        fp.probability > 50 ? 'bg-red-500' : fp.probability > 25 ? 'bg-yellow-500' : 'bg-green-500'
                      }`}
                      style={{ width: `${fp.probability}%` }}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">{fp.reason}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Maintenance Windows Table */}
          <div className="bg-card rounded-lg border border-border p-4">
            <div className="flex items-center gap-2 mb-4">
              <Wrench className="h-4 w-4 text-blue-400" />
              <span className="text-sm font-semibold text-foreground">Maintenance Windows</span>
            </div>
            {predictions.maintenanceWindows.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">No maintenance needed at this time</p>
            ) : (
              <div className="space-y-2">
                {predictions.maintenanceWindows.map((mw, i) => (
                  <div key={i} className={`rounded-lg p-3 border ${URGENCY_STYLES[mw.urgency]}`}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-medium">{mw.robotName}</span>
                      <span className="text-xs font-semibold uppercase">{mw.urgency}</span>
                    </div>
                    <p className="text-xs opacity-80">{mw.reason}</p>
                    <p className="text-xs mt-1 opacity-60">Suggested: {mw.suggestedTime}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  )
}
