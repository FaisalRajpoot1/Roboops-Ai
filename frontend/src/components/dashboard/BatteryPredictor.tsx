import { useState, useEffect, useCallback } from 'react'
import { BatteryWarning, Loader2, AlertTriangle, Shield } from 'lucide-react'
import { AreaChart, Area, ResponsiveContainer } from 'recharts'
import { cn } from '@/lib/utils'
import api from '@/services/api'

// ── Types ─────────────────────────────────────────────────────────────────

interface BatteryPrediction {
  robotId: string
  robotName: string
  currentBattery: number
  drainRatePerMin: number
  minutesUntilEmpty: number
  minutesUntilChargeNeeded: number
  riskLevel: 'critical' | 'warning' | 'ok'
  recommendation: string
}

// ── Helpers ───────────────────────────────────────────────────────────────

function getBatteryColor(battery: number): string {
  if (battery > 60) return '#22c55e'
  if (battery >= 25) return '#eab308'
  return '#ef4444'
}

function getRiskStyle(level: string): { bg: string; text: string; label: string; pulse: boolean } {
  switch (level) {
    case 'critical':
      return { bg: 'bg-red-500/15 border-red-500/30', text: 'text-red-400', label: 'Critical', pulse: true }
    case 'warning':
      return { bg: 'bg-yellow-500/15 border-yellow-500/30', text: 'text-yellow-400', label: 'Warning', pulse: false }
    case 'ok':
      return { bg: 'bg-green-500/15 border-green-500/30', text: 'text-green-400', label: 'OK', pulse: false }
    default:
      return { bg: 'bg-secondary border-border', text: 'text-muted-foreground', label: level, pulse: false }
  }
}

function generateDrainCurve(
  currentBattery: number,
  drainRatePerMin: number,
  minutesUntilEmpty: number
): Array<{ time: number; battery: number }> {
  const points: Array<{ time: number; battery: number }> = []
  const totalMinutes = Math.min(minutesUntilEmpty, 120) // cap at 2 hours
  const steps = 12
  const stepSize = totalMinutes / steps

  for (let i = 0; i <= steps; i++) {
    const time = Math.round(i * stepSize)
    const battery = Math.max(0, Math.round((currentBattery - drainRatePerMin * time) * 10) / 10)
    points.push({ time, battery })
  }

  return points
}

// ── Component ─────────────────────────────────────────────────────────────

export default function BatteryPredictor() {
  const [predictions, setPredictions] = useState<BatteryPrediction[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const fetchPredictions = useCallback(async () => {
    try {
      const response = await api.get('/robots/battery-predictions')
      const data = response.data?.data ?? response.data
      if (Array.isArray(data)) {
        setPredictions(data)
      }
      setError(null)
    } catch (err) {
      console.error('Failed to fetch battery predictions:', err)
      setError('Failed to load predictions')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchPredictions()
    const interval = setInterval(fetchPredictions, 10_000)
    return () => clearInterval(interval)
  }, [fetchPredictions])

  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-border/50 bg-secondary/30">
        <div className="flex items-center gap-2">
          <BatteryWarning className="h-4 w-4 text-orange-400" />
          <span className="text-sm font-semibold text-foreground">
            Battery Life Predictions
          </span>
        </div>
        {predictions.some((p) => p.riskLevel === 'critical') && (
          <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/15 border border-red-500/20 animate-pulse">
            <AlertTriangle className="h-3 w-3 text-red-400" />
            <span className="text-[9px] font-semibold text-red-400">ALERT</span>
          </span>
        )}
      </div>

      {/* Content */}
      <div className="p-3">
        {/* Loading */}
        {loading && (
          <div className="flex items-center justify-center py-6 gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            <span className="text-xs text-muted-foreground">Loading predictions...</span>
          </div>
        )}

        {/* Error */}
        {error && !loading && (
          <div className="text-center py-4">
            <p className="text-xs text-red-400">{error}</p>
          </div>
        )}

        {/* Empty */}
        {!loading && !error && predictions.length === 0 && (
          <div className="text-center py-6">
            <Shield className="h-8 w-8 text-muted-foreground/50 mx-auto mb-2" />
            <p className="text-xs text-muted-foreground">No robots found</p>
          </div>
        )}

        {/* Predictions list */}
        {!loading && predictions.length > 0 && (
          <div className="space-y-2.5">
            {predictions.map((pred) => {
              const risk = getRiskStyle(pred.riskLevel)
              const batteryColor = getBatteryColor(pred.currentBattery)
              const drainCurve = generateDrainCurve(
                pred.currentBattery,
                pred.drainRatePerMin,
                pred.minutesUntilEmpty
              )
              const chargeText =
                pred.minutesUntilChargeNeeded >= 9999
                  ? 'N/A (charging or idle)'
                  : `~${pred.minutesUntilChargeNeeded} min`

              return (
                <div
                  key={pred.robotId}
                  className="p-2.5 rounded-md bg-secondary/20 hover:bg-secondary/40 transition-colors"
                >
                  {/* Top row: name, battery gauge, risk badge */}
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-foreground">
                        {pred.robotName}
                      </span>
                      {/* Battery gauge */}
                      <div className="flex items-center gap-1.5">
                        <div className="w-10 h-2 rounded-full bg-secondary overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${pred.currentBattery}%`,
                              backgroundColor: batteryColor,
                            }}
                          />
                        </div>
                        <span
                          className="text-[10px] font-mono font-semibold"
                          style={{ color: batteryColor }}
                        >
                          {pred.currentBattery}%
                        </span>
                      </div>
                    </div>
                    <span
                      className={cn(
                        'flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[9px] font-semibold',
                        risk.bg,
                        risk.text,
                        risk.pulse && 'animate-pulse'
                      )}
                    >
                      {risk.label}
                    </span>
                  </div>

                  {/* Stats row */}
                  <div className="flex items-center gap-3 mb-1.5 text-[10px] text-muted-foreground">
                    <span>
                      Drain: <span className="font-mono text-foreground">{pred.drainRatePerMin}%/min</span>
                    </span>
                    <span>
                      Charge in: <span className="font-mono text-foreground">{chargeText}</span>
                    </span>
                  </div>

                  {/* Sparkline */}
                  {pred.drainRatePerMin > 0 && (
                    <div className="h-8 mb-1.5">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={drainCurve} margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
                          <defs>
                            <linearGradient id={`drain-${pred.robotId}`} x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor={batteryColor} stopOpacity={0.3} />
                              <stop offset="95%" stopColor={batteryColor} stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <Area
                            type="monotone"
                            dataKey="battery"
                            stroke={batteryColor}
                            strokeWidth={1.5}
                            fill={`url(#drain-${pred.robotId})`}
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  )}

                  {/* Recommendation */}
                  <p className="text-[10px] text-muted-foreground leading-relaxed">
                    {pred.recommendation}
                  </p>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
