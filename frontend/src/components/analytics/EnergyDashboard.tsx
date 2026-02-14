import { useState, useEffect, useCallback } from 'react'
import {
  Zap,
  Leaf,
  RefreshCw,
} from 'lucide-react'
import {
  BarChart,
  Bar,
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

interface RobotEnergy {
  id: string
  name: string
  energyKWh: number
  tasksCompleted: number
  efficiency: number
}

interface EnergyMetrics {
  totalEnergyKWh: number
  energyPerTask: number
  efficiencyScore: number
  perRobot: RobotEnergy[]
  carbonFootprint: number
  chargingEnergy: number
  peakUsageHour: number
  trend: number[]
}

// ── Component ─────────────────────────────────────────────────────────────

export default function EnergyDashboard() {
  const [data, setData] = useState<EnergyMetrics | null>(null)
  const [loading, setLoading] = useState(false)

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get('/analytics/energy')
      const result = res.data?.data ?? res.data
      setData(result)
    } catch (err) {
      console.error('Failed to fetch energy metrics:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const trendData = data
    ? data.trend.map((value, idx) => ({
        time: `${idx * 5}m`,
        energy: value,
      }))
    : []

  const robotBarData = data
    ? data.perRobot.map((r) => ({
        name: r.name,
        energy: r.energyKWh,
        tasks: r.tasksCompleted,
      }))
    : []

  // Carbon offset: 1 mature tree absorbs ~22 kg CO2 per year = ~0.06 kg/day
  const treesNeeded = data ? Math.ceil(data.carbonFootprint / 0.06) : 0
  // Manual delivery comparison: assume 3x less efficient
  const manualEfficiencyGain = 67 // ~67% more efficient

  return (
    <div className="rounded-xl border border-border bg-card p-5 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
            <Zap className="h-4.5 w-4.5 text-emerald-400" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-foreground">Energy & Sustainability</h3>
            <p className="text-xs text-muted-foreground">Fleet energy consumption and efficiency metrics</p>
          </div>
        </div>
        <button
          onClick={fetchData}
          disabled={loading}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-secondary/50 text-muted-foreground border border-border rounded-lg hover:bg-secondary transition-all disabled:opacity-50"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
          Refresh
        </button>
      </div>

      {!data && loading && (
        <div className="flex items-center justify-center py-12">
          <RefreshCw className="h-6 w-6 animate-spin text-emerald-400" />
          <span className="ml-2 text-sm text-muted-foreground">Loading energy data...</span>
        </div>
      )}

      {data && (
        <div className="space-y-5">
          {/* Hero Metric */}
          <div className="text-center p-4 rounded-lg border border-emerald-500/20 bg-emerald-500/5">
            <p className="text-xs font-medium text-emerald-400 uppercase tracking-wide">Total Energy Consumed</p>
            <p className="text-4xl font-bold text-emerald-400 mt-1">{data.totalEnergyKWh.toFixed(2)}</p>
            <p className="text-sm text-muted-foreground">kWh</p>
          </div>

          {/* Stats Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="rounded-lg border border-border bg-secondary/20 p-3 text-center">
              <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">Energy/Task</p>
              <p className="text-lg font-bold text-foreground mt-1">{data.energyPerTask.toFixed(3)}</p>
              <p className="text-[10px] text-muted-foreground">kWh</p>
            </div>
            <div className="rounded-lg border border-border bg-secondary/20 p-3 text-center">
              <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">Efficiency Score</p>
              <p className="text-lg font-bold text-foreground mt-1">{data.efficiencyScore.toFixed(1)}</p>
              <p className="text-[10px] text-muted-foreground">tasks/kWh</p>
            </div>
            <div className="rounded-lg border border-border bg-secondary/20 p-3 text-center">
              <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">Carbon Footprint</p>
              <p className="text-lg font-bold text-foreground mt-1">{data.carbonFootprint.toFixed(2)}</p>
              <p className="text-[10px] text-muted-foreground">kg CO2</p>
            </div>
            <div className="rounded-lg border border-border bg-secondary/20 p-3 text-center">
              <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">Charging Energy</p>
              <p className="text-lg font-bold text-foreground mt-1">{data.chargingEnergy.toFixed(2)}</p>
              <p className="text-[10px] text-muted-foreground">kWh</p>
            </div>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Per-Robot Energy Bar Chart */}
            <div>
              <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Per-Robot Energy Breakdown</h4>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={robotBarData} layout="vertical" barSize={16}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.3} horizontal={false} />
                    <XAxis
                      type="number"
                      tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}
                      tickLine={false}
                      axisLine={false}
                      unit=" kWh"
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}
                      tickLine={false}
                      axisLine={false}
                      width={80}
                    />
                    <Tooltip
                      formatter={(value: number, name: string) => [
                        name === 'energy' ? `${value.toFixed(2)} kWh` : `${value} tasks`,
                        name === 'energy' ? 'Energy' : 'Tasks',
                      ]}
                      contentStyle={{
                        backgroundColor: 'hsl(var(--card))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="energy" fill="#10b981" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Energy Trend Line Chart */}
            <div>
              <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Energy Consumption Trend</h4>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.3} />
                    <XAxis
                      dataKey="time"
                      tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}
                      tickLine={false}
                      axisLine={false}
                      unit=" kWh"
                    />
                    <Tooltip
                      formatter={(value: number) => [`${value.toFixed(3)} kWh`, 'Energy']}
                      contentStyle={{
                        backgroundColor: 'hsl(var(--card))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="energy"
                      stroke="#10b981"
                      strokeWidth={2}
                      dot={{ fill: '#10b981', r: 3 }}
                      activeDot={{ r: 5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Sustainability Section */}
          <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-4">
            <div className="flex items-center gap-2 mb-3">
              <Leaf className="h-5 w-5 text-emerald-400" />
              <h4 className="text-sm font-semibold text-emerald-400">Sustainability Impact</h4>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="text-center p-2 rounded-md bg-emerald-500/10">
                <p className="text-[10px] text-emerald-300/70 uppercase tracking-wide">Trees Needed to Offset</p>
                <p className="text-xl font-bold text-emerald-400 mt-0.5">{treesNeeded}</p>
                <p className="text-[10px] text-emerald-300/50">per day of operation</p>
              </div>
              <div className="text-center p-2 rounded-md bg-emerald-500/10">
                <p className="text-[10px] text-emerald-300/70 uppercase tracking-wide">vs Manual Delivery</p>
                <p className="text-xl font-bold text-emerald-400 mt-0.5">{manualEfficiencyGain}%</p>
                <p className="text-[10px] text-emerald-300/50">more energy efficient</p>
              </div>
              <div className="text-center p-2 rounded-md bg-emerald-500/10">
                <p className="text-[10px] text-emerald-300/70 uppercase tracking-wide">Peak Usage Hour</p>
                <p className="text-xl font-bold text-emerald-400 mt-0.5">{String(data.peakUsageHour).padStart(2, '0')}:00</p>
                <p className="text-[10px] text-emerald-300/50">most active robots</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
