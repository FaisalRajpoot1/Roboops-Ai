import { useMemo, useEffect, useState } from 'react'
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  Legend,
  Label,
} from 'recharts'
import api from '@/services/api'

// ---------------------------------------------------------------------------
// Custom dark tooltip
// ---------------------------------------------------------------------------
interface CustomTooltipProps {
  active?: boolean
  payload?: Array<{ name: string; value: number; color: string }>
  label?: string
  formatter?: (value: number, name: string) => string
}

function DarkTooltip({ active, payload, label, formatter }: CustomTooltipProps) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 shadow-xl">
      {label && <p className="mb-1 text-xs text-muted-foreground">{label}</p>}
      {payload.map((entry, i) => (
        <p key={i} className="text-sm font-medium text-foreground" style={{ color: entry.color }}>
          {entry.name}:{' '}
          {formatter ? formatter(entry.value, entry.name) : entry.value}
        </p>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Mock data generators
// ---------------------------------------------------------------------------
function generateCompletionRateData() {
  const data = []
  const now = new Date()
  for (let i = 23; i >= 0; i--) {
    const d = new Date(now)
    d.setHours(d.getHours() - i, 0, 0, 0)
    const hour = d.getHours()
    let base = 95
    if (hour >= 14 && hour <= 15) base = 89
    else if (hour >= 13 || hour === 16) base = 92
    else if (hour >= 0 && hour <= 6) base = 97
    const value = Math.min(100, Math.max(85, base + (Math.random() * 4 - 2)))
    data.push({
      time: `${hour.toString().padStart(2, '0')}:00`,
      rate: parseFloat(value.toFixed(1)),
    })
  }
  return data
}

function generateDeliveryTimeData() {
  const data = []
  for (let h = 8; h <= 20; h++) {
    let base = 3
    if (h >= 14 && h <= 16) base = 6.5
    else if (h === 12 || h === 13) base = 4.5
    const value = Math.max(1.5, base + (Math.random() * 1.5 - 0.75))
    data.push({
      hour: `${h > 12 ? h - 12 : h}${h >= 12 ? 'PM' : 'AM'}`,
      time: parseFloat(value.toFixed(1)),
    })
  }
  return data
}

function generateUtilizationData() {
  const data = []
  const now = new Date()
  for (let i = 23; i >= 0; i--) {
    const d = new Date(now)
    d.setHours(d.getHours() - i, 0, 0, 0)
    const hour = d.getHours()
    let active: number, idle: number, charging: number, offline: number
    if (hour >= 8 && hour <= 18) {
      active = 55 + Math.random() * 15
      idle = 10 + Math.random() * 10
      charging = 10 + Math.random() * 8
      offline = 5 + Math.random() * 5
    } else if (hour >= 22 || hour <= 5) {
      active = 5 + Math.random() * 10
      idle = 15 + Math.random() * 10
      charging = 45 + Math.random() * 15
      offline = 10 + Math.random() * 10
    } else {
      active = 25 + Math.random() * 15
      idle = 20 + Math.random() * 10
      charging = 25 + Math.random() * 10
      offline = 8 + Math.random() * 5
    }
    const total = active + idle + charging + offline
    data.push({
      time: `${hour.toString().padStart(2, '0')}:00`,
      Active: parseFloat(((active / total) * 100).toFixed(1)),
      Idle: parseFloat(((idle / total) * 100).toFixed(1)),
      Charging: parseFloat(((charging / total) * 100).toFixed(1)),
      Offline: parseFloat(((offline / total) * 100).toFixed(1)),
    })
  }
  return data
}

function generateTaskDistributionData() {
  return [
    { name: 'Medication', value: 423, color: '#3b82f6' },
    { name: 'Lab Samples', value: 235, color: '#22c55e' },
    { name: 'Supplies', value: 188, color: '#f97316' },
    { name: 'Equipment', value: 94, color: '#a855f7' },
  ]
}

// ---------------------------------------------------------------------------
// Delivery bar color helper
// ---------------------------------------------------------------------------
function getBarColor(time: number) {
  if (time < 5) return '#22c55e'
  if (time <= 8) return '#eab308'
  return '#f97316'
}

// ---------------------------------------------------------------------------
// Pie chart center label renderer
// ---------------------------------------------------------------------------
function PieCenterLabel({ viewBox, total }: { viewBox?: { cx: number; cy: number }; total: number }) {
  if (!viewBox) return null
  const { cx, cy } = viewBox
  return (
    <g>
      <text x={cx} y={cy - 6} textAnchor="middle" dominantBaseline="central" fill="#f8fafc" fontSize={22} fontWeight={700}>
        {total}
      </text>
      <text x={cx} y={cy + 16} textAnchor="middle" dominantBaseline="central" fill="#94a3b8" fontSize={11}>
        Total Tasks
      </text>
    </g>
  )
}

// ---------------------------------------------------------------------------
// Shared axis / grid props
// ---------------------------------------------------------------------------
const gridStyle = { stroke: '#1e293b', strokeDasharray: '3 3' }
const axisTickStyle = { fill: '#94a3b8', fontSize: 11 }
const axisLineStyle = { stroke: '#1e293b' }

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export default function PerformanceCharts() {
  const [chartData, setChartData] = useState<Record<string, any> | null>(null)

  useEffect(() => {
    api.get('/analytics/charts')
      .then((res) => {
        const data = res.data?.data ?? res.data
        setChartData(data)
      })
      .catch(() => {
        // Silently fail, show fallback generated data
      })
  }, [])

  const completionData = useMemo(() => {
    if (chartData?.completionRate && Array.isArray(chartData.completionRate) && chartData.completionRate.length > 0) {
      return chartData.completionRate.map((d: any) => ({
        time: d.time || d.label || d.timestamp || '',
        rate: d.value ?? d.rate ?? 0,
      }))
    }
    return generateCompletionRateData()
  }, [chartData])

  const deliveryTimeData = useMemo(() => {
    if (chartData?.avgDeliveryTime && Array.isArray(chartData.avgDeliveryTime) && chartData.avgDeliveryTime.length > 0) {
      return chartData.avgDeliveryTime.map((d: any) => ({
        hour: d.hour || d.label || d.time || '',
        time: d.value ?? d.time ?? 0,
      }))
    }
    return generateDeliveryTimeData()
  }, [chartData])

  const utilizationData = useMemo(() => {
    if (chartData?.robotUtilization && Array.isArray(chartData.robotUtilization) && chartData.robotUtilization.length > 0) {
      return chartData.robotUtilization.map((d: any) => {
        const total = (d.active || 0) + (d.idle || 0) + (d.charging || 0) + (d.offline || 0)
        if (total === 0) {
          return { time: d.time || '', Active: 0, Idle: 0, Charging: 0, Offline: 0 }
        }
        return {
          time: d.time || '',
          Active: parseFloat(((d.active / total) * 100).toFixed(1)),
          Idle: parseFloat(((d.idle / total) * 100).toFixed(1)),
          Charging: parseFloat(((d.charging / total) * 100).toFixed(1)),
          Offline: parseFloat(((d.offline / total) * 100).toFixed(1)),
        }
      })
    }
    return generateUtilizationData()
  }, [chartData])

  const taskDistData = useMemo(() => {
    if (chartData?.taskDistribution && Array.isArray(chartData.taskDistribution) && chartData.taskDistribution.length > 0) {
      return chartData.taskDistribution.map((d: any) => ({
        name: d.name || 'Unknown',
        value: d.value ?? 0,
        color: d.color || '#3b82f6',
      }))
    }
    return generateTaskDistributionData()
  }, [chartData])

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      {/* ---- Chart 1: Delivery Completion Rate ---- */}
      <div className="rounded-xl border border-border bg-card p-5">
        <h3 className="mb-4 text-sm font-semibold text-foreground">
          Delivery Completion Rate
        </h3>
        <ResponsiveContainer width="100%" height={260}>
          <LineChart data={completionData}>
            <defs>
              <linearGradient id="completionGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid {...gridStyle} />
            <XAxis
              dataKey="time"
              tick={axisTickStyle}
              axisLine={axisLineStyle}
              tickLine={false}
              interval={3}
            />
            <YAxis
              domain={[80, 100]}
              tick={axisTickStyle}
              axisLine={axisLineStyle}
              tickLine={false}
              tickFormatter={(v: number) => `${v}%`}
            />
            <Tooltip
              content={
                <DarkTooltip formatter={(v) => `${v}%`} />
              }
            />
            <ReferenceLine
              y={95}
              stroke="#22c55e"
              strokeDasharray="6 3"
              label={{ value: '95% Target', fill: '#22c55e', fontSize: 11, position: 'insideTopRight' }}
            />
            <Line
              type="monotone"
              dataKey="rate"
              name="Completion Rate"
              stroke="#3b82f6"
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 4, fill: '#3b82f6', stroke: '#fff', strokeWidth: 2 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* ---- Chart 2: Average Delivery Time ---- */}
      <div className="rounded-xl border border-border bg-card p-5">
        <h3 className="mb-4 text-sm font-semibold text-foreground">
          Average Delivery Time
        </h3>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={deliveryTimeData}>
            <CartesianGrid {...gridStyle} />
            <XAxis
              dataKey="hour"
              tick={axisTickStyle}
              axisLine={axisLineStyle}
              tickLine={false}
            />
            <YAxis
              tick={axisTickStyle}
              axisLine={axisLineStyle}
              tickLine={false}
              tickFormatter={(v: number) => `${v}m`}
            />
            <Tooltip
              content={
                <DarkTooltip formatter={(v) => `${v} min`} />
              }
            />
            <ReferenceLine
              y={5}
              stroke="#22c55e"
              strokeDasharray="6 3"
              label={{ value: '5 min target', fill: '#22c55e', fontSize: 11, position: 'insideTopRight' }}
            />
            <Bar dataKey="time" name="Delivery Time" radius={[4, 4, 0, 0]}>
              {deliveryTimeData.map((entry, i) => (
                <Cell key={i} fill={getBarColor(entry.time)} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* ---- Chart 3: Robot Utilization (Stacked Area) ---- */}
      <div className="rounded-xl border border-border bg-card p-5">
        <h3 className="mb-4 text-sm font-semibold text-foreground">
          Robot Utilization
        </h3>
        <ResponsiveContainer width="100%" height={260}>
          <AreaChart data={utilizationData}>
            <defs>
              <linearGradient id="activeGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#22c55e" stopOpacity={0.4} />
                <stop offset="95%" stopColor="#22c55e" stopOpacity={0.05} />
              </linearGradient>
              <linearGradient id="idleGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#eab308" stopOpacity={0.4} />
                <stop offset="95%" stopColor="#eab308" stopOpacity={0.05} />
              </linearGradient>
              <linearGradient id="chargingGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
                <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.05} />
              </linearGradient>
              <linearGradient id="offlineGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#6b7280" stopOpacity={0.4} />
                <stop offset="95%" stopColor="#6b7280" stopOpacity={0.05} />
              </linearGradient>
            </defs>
            <CartesianGrid {...gridStyle} />
            <XAxis
              dataKey="time"
              tick={axisTickStyle}
              axisLine={axisLineStyle}
              tickLine={false}
              interval={3}
            />
            <YAxis
              tick={axisTickStyle}
              axisLine={axisLineStyle}
              tickLine={false}
              tickFormatter={(v: number) => `${v}%`}
            />
            <Tooltip
              content={
                <DarkTooltip formatter={(v) => `${v}%`} />
              }
            />
            <Legend
              iconType="circle"
              iconSize={8}
              wrapperStyle={{ fontSize: 11, color: '#94a3b8' }}
            />
            <Area
              type="monotone"
              dataKey="Active"
              stackId="1"
              stroke="#22c55e"
              fill="url(#activeGrad)"
              strokeWidth={1.5}
            />
            <Area
              type="monotone"
              dataKey="Idle"
              stackId="1"
              stroke="#eab308"
              fill="url(#idleGrad)"
              strokeWidth={1.5}
            />
            <Area
              type="monotone"
              dataKey="Charging"
              stackId="1"
              stroke="#3b82f6"
              fill="url(#chargingGrad)"
              strokeWidth={1.5}
            />
            <Area
              type="monotone"
              dataKey="Offline"
              stackId="1"
              stroke="#6b7280"
              fill="url(#offlineGrad)"
              strokeWidth={1.5}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* ---- Chart 4: Task Distribution (Donut) ---- */}
      <div className="rounded-xl border border-border bg-card p-5">
        <h3 className="mb-4 text-sm font-semibold text-foreground">
          Task Distribution
        </h3>
        <div className="flex items-center gap-6">
          <ResponsiveContainer width="55%" height={260}>
            <PieChart>
              <Pie
                data={taskDistData}
                cx="50%"
                cy="50%"
                innerRadius={65}
                outerRadius={100}
                paddingAngle={3}
                dataKey="value"
                stroke="none"
                animationDuration={800}
              >
                {taskDistData.map((entry, i) => (
                  <Cell key={i} fill={entry.color} />
                ))}
                <Label
                  content={<PieCenterLabel total={taskDistData.reduce((s, d) => s + d.value, 0)} />}
                  position="center"
                />
              </Pie>
              <Tooltip
                content={
                  <DarkTooltip
                    formatter={(v) => {
                      const total = taskDistData.reduce((s, d) => s + d.value, 0)
                      return `${v} (${((v / total) * 100).toFixed(1)}%)`
                    }}
                  />
                }
              />
            </PieChart>
          </ResponsiveContainer>

          {/* Legend */}
          <div className="flex flex-col gap-3">
            {taskDistData.map((entry) => {
              const total = taskDistData.reduce((s, d) => s + d.value, 0)
              const pct = ((entry.value / total) * 100).toFixed(1)
              return (
                <div key={entry.name} className="flex items-center gap-2.5">
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: entry.color }}
                  />
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {entry.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {entry.value} tasks ({pct}%)
                    </p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
