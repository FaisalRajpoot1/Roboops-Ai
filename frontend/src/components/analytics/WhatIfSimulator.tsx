import { useState } from 'react'
import {
  FlaskConical,
  Play,
  ArrowUp,
  ArrowDown,
  Minus,
  Loader2,
  BarChart3,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'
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

interface SimResults {
  current: {
    avgCompletionTime: number
    fleetUtilization: number
    tasksPerHour: number
    estimatedFailures: number
    bottleneck: string
  }
  projected: {
    avgCompletionTime: number
    fleetUtilization: number
    tasksPerHour: number
    estimatedFailures: number
    bottleneck: string
  }
  scenarioParams: {
    robotCount: number
    taskFrequency: string
    speedMultiplier: number
    failureRate: number
    emergencyProbability: number
  }
}

const FREQ_OPTIONS = ['low', 'medium', 'high', 'extreme'] as const

export default function WhatIfSimulator() {
  const [robotCount, setRobotCount] = useState(3)
  const [taskFrequency, setTaskFrequency] = useState<string>('medium')
  const [speedMultiplier, setSpeedMultiplier] = useState(1)
  const [failureRate, setFailureRate] = useState(5)
  const [emergencyProb, setEmergencyProb] = useState(5)
  const [results, setResults] = useState<SimResults | null>(null)
  const [loading, setLoading] = useState(false)

  const runSimulation = async () => {
    setLoading(true)
    try {
      const res = await api.post('/analytics/what-if', {
        robotCount,
        taskFrequency,
        speedMultiplier,
        failureRate,
        emergencyProbability: emergencyProb,
      })
      const data = res.data?.data ?? res.data
      setResults(data)
    } catch (err) {
      console.error('Failed to run simulation:', err)
    } finally {
      setLoading(false)
    }
  }

  const getChangeIndicator = (current: number, projected: number, inverse = false) => {
    const diff = projected - current
    const pctChange = current !== 0 ? Math.round((diff / current) * 100) : 0
    const isPositive = inverse ? diff < 0 : diff > 0

    if (Math.abs(pctChange) < 1) {
      return { icon: Minus, color: 'text-muted-foreground', pctChange: 0, label: 'No change' }
    }
    if (isPositive) {
      return { icon: ArrowUp, color: 'text-green-400', pctChange: Math.abs(pctChange), label: `+${Math.abs(pctChange)}%` }
    }
    return { icon: ArrowDown, color: 'text-red-400', pctChange: Math.abs(pctChange), label: `-${Math.abs(pctChange)}%` }
  }

  const chartData = results ? [
    {
      name: 'Completion Time (min)',
      Current: results.current.avgCompletionTime,
      Projected: results.projected.avgCompletionTime,
    },
    {
      name: 'Utilization (%)',
      Current: results.current.fleetUtilization,
      Projected: results.projected.fleetUtilization,
    },
    {
      name: 'Tasks/Hour',
      Current: results.current.tasksPerHour,
      Projected: results.projected.tasksPerHour,
    },
    {
      name: 'Est. Failures',
      Current: results.current.estimatedFailures,
      Projected: results.projected.estimatedFailures,
    },
  ] : []

  return (
    <div className="rounded-xl border border-border bg-card p-5 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-lg bg-teal-500/10 border border-teal-500/20 flex items-center justify-center">
            <FlaskConical className="h-4.5 w-4.5 text-teal-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold text-foreground">What-If Simulator</h3>
              <span className="rounded-full bg-teal-500/10 px-2 py-0.5 text-[10px] font-medium text-teal-400 border border-teal-500/20">Beta</span>
            </div>
            <p className="text-xs text-muted-foreground">Test fleet scenarios with custom parameters</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Scenario Builder */}
        <div className="space-y-4">
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Scenario Parameters</h4>

          {/* Robot Count */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-foreground">Number of Robots</label>
              <span className="text-xs font-mono text-primary font-bold">{robotCount}</span>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              value={robotCount}
              onChange={(e) => setRobotCount(Number(e.target.value))}
              className="w-full h-1.5 bg-secondary rounded-full appearance-none cursor-pointer accent-primary"
            />
            <div className="flex justify-between text-[10px] text-muted-foreground/50 mt-0.5">
              <span>1</span>
              <span>10</span>
            </div>
          </div>

          {/* Task Frequency */}
          <div>
            <label className="text-xs font-medium text-foreground mb-1.5 block">Task Frequency</label>
            <div className="grid grid-cols-4 gap-1.5">
              {FREQ_OPTIONS.map((freq) => (
                <button
                  key={freq}
                  onClick={() => setTaskFrequency(freq)}
                  className={cn(
                    'px-2 py-1.5 text-xs font-medium rounded-md border transition-all duration-200',
                    taskFrequency === freq
                      ? 'bg-primary/15 text-primary border-primary/30'
                      : 'bg-secondary/30 text-muted-foreground border-border hover:bg-secondary/50'
                  )}
                >
                  {freq.charAt(0).toUpperCase() + freq.slice(1)}
                </button>
              ))}
            </div>
          </div>

          {/* Speed Multiplier */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-foreground">Speed Multiplier</label>
              <span className="text-xs font-mono text-primary font-bold">{speedMultiplier}x</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={3}
              step={0.1}
              value={speedMultiplier}
              onChange={(e) => setSpeedMultiplier(Number(e.target.value))}
              className="w-full h-1.5 bg-secondary rounded-full appearance-none cursor-pointer accent-primary"
            />
            <div className="flex justify-between text-[10px] text-muted-foreground/50 mt-0.5">
              <span>0.5x</span>
              <span>3x</span>
            </div>
          </div>

          {/* Failure Rate */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-foreground">Failure Rate</label>
              <span className="text-xs font-mono text-primary font-bold">{failureRate}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={50}
              value={failureRate}
              onChange={(e) => setFailureRate(Number(e.target.value))}
              className="w-full h-1.5 bg-secondary rounded-full appearance-none cursor-pointer accent-primary"
            />
            <div className="flex justify-between text-[10px] text-muted-foreground/50 mt-0.5">
              <span>0%</span>
              <span>50%</span>
            </div>
          </div>

          {/* Emergency Probability */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-foreground">Emergency Probability</label>
              <span className="text-xs font-mono text-primary font-bold">{emergencyProb}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={30}
              value={emergencyProb}
              onChange={(e) => setEmergencyProb(Number(e.target.value))}
              className="w-full h-1.5 bg-secondary rounded-full appearance-none cursor-pointer accent-primary"
            />
            <div className="flex justify-between text-[10px] text-muted-foreground/50 mt-0.5">
              <span>0%</span>
              <span>30%</span>
            </div>
          </div>

          {/* Run Button */}
          <button
            onClick={runSimulation}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-teal-500/15 text-teal-400 border border-teal-500/25 rounded-lg hover:bg-teal-500/25 transition-all duration-200 disabled:opacity-50"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            {loading ? 'Running Simulation...' : 'Run Simulation'}
          </button>
        </div>

        {/* Results Panel */}
        <div className="space-y-4">
          <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Simulation Results</h4>

          {!results && !loading && (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <BarChart3 className="h-10 w-10 text-muted-foreground/20 mb-3" />
              <p className="text-sm text-muted-foreground">Configure scenario parameters and run the simulation</p>
              <p className="text-xs text-muted-foreground/60 mt-1">Results will compare current vs projected metrics</p>
            </div>
          )}

          {loading && (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-teal-400" />
              <span className="ml-2 text-sm text-muted-foreground">Computing projections...</span>
            </div>
          )}

          {results && !loading && (
            <div className="space-y-4">
              {/* Comparison Metrics */}
              <div className="space-y-2">
                {[
                  { label: 'Avg Completion Time', unit: 'min', current: results.current.avgCompletionTime, projected: results.projected.avgCompletionTime, inverse: true },
                  { label: 'Fleet Utilization', unit: '%', current: results.current.fleetUtilization, projected: results.projected.fleetUtilization, inverse: false },
                  { label: 'Tasks Per Hour', unit: '', current: results.current.tasksPerHour, projected: results.projected.tasksPerHour, inverse: false },
                  { label: 'Estimated Failures', unit: '', current: results.current.estimatedFailures, projected: results.projected.estimatedFailures, inverse: true },
                ].map((metric) => {
                  const change = getChangeIndicator(metric.current, metric.projected, metric.inverse)
                  const ChangeIcon = change.icon
                  return (
                    <div key={metric.label} className="flex items-center gap-3 p-2.5 rounded-lg border border-border bg-secondary/20">
                      <div className="flex-1 min-w-0">
                        <span className="text-xs text-muted-foreground">{metric.label}</span>
                        <div className="flex items-center gap-3 mt-0.5">
                          <span className="text-xs text-muted-foreground/70">
                            Current: <span className="font-semibold text-foreground">{metric.current}{metric.unit}</span>
                          </span>
                          <span className="text-muted-foreground/30">|</span>
                          <span className="text-xs text-muted-foreground/70">
                            Projected: <span className="font-semibold text-foreground">{metric.projected}{metric.unit}</span>
                          </span>
                        </div>
                      </div>
                      <div className={cn('flex items-center gap-1', change.color)}>
                        <ChangeIcon className="h-3.5 w-3.5" />
                        <span className="text-xs font-semibold">{change.label}</span>
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Bottleneck */}
              {results.projected.bottleneck !== 'None identified' && (
                <div className="p-2.5 rounded-lg border border-yellow-500/20 bg-yellow-500/5">
                  <span className="text-xs font-medium text-yellow-400">Bottleneck Identified: </span>
                  <span className="text-xs text-foreground">{results.projected.bottleneck}</span>
                </div>
              )}

              {/* Bar Chart */}
              <div className="h-56 mt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} barGap={4}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.3} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}
                      tickLine={false}
                      axisLine={false}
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
                    <Legend
                      wrapperStyle={{ fontSize: '11px' }}
                    />
                    <Bar dataKey="Current" fill="#6366f1" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="Projected" fill="#14b8a6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
