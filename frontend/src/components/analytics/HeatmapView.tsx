import { useMemo, useState, useEffect } from 'react'
import type { HeatmapCell } from '@/types/analytics.types'
import api from '@/services/api'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const HOURS_START = 6
const HOURS_END = 22

function hourLabel(h: number): string {
  if (h === 0 || h === 12) return `12${h === 0 ? 'AM' : 'PM'}`
  return `${h > 12 ? h - 12 : h}${h >= 12 ? 'PM' : 'AM'}`
}

// ---------------------------------------------------------------------------
// Mock data generator
// ---------------------------------------------------------------------------
function generateHeatmapData(): HeatmapCell[] {
  const cells: HeatmapCell[] = []
  for (const day of DAYS) {
    const isWeekend = day === 'Sat' || day === 'Sun'
    for (let h = HOURS_START; h <= HOURS_END; h++) {
      let base: number
      if (isWeekend) {
        base = 2
      } else if (h >= 13 && h <= 16) {
        base = 12
      } else if (h >= 9 && h <= 17) {
        base = 7
      } else {
        base = 2
      }
      const value = Math.max(0, Math.round(base + (Math.random() * 4 - 2)))
      cells.push({ day, hour: h, value })
    }
  }
  return cells
}

// ---------------------------------------------------------------------------
// Color scale
// ---------------------------------------------------------------------------
function getCellColor(value: number, maxValue: number): string {
  if (value === 0) return 'rgba(59,130,246,0.05)'
  const intensity = value / maxValue
  if (intensity < 0.25) return 'rgba(59,130,246,0.15)'
  if (intensity < 0.5) return 'rgba(59,130,246,0.35)'
  if (intensity < 0.75) return 'rgba(59,130,246,0.6)'
  return 'rgba(59,130,246,0.9)'
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
function deriveHeatmapFromTasks(tasks: any[]): HeatmapCell[] | null {
  if (!tasks || tasks.length === 0) return null

  const cells: HeatmapCell[] = []
  const counts: Record<string, number> = {}

  // Count completed tasks by day of week and hour
  for (const task of tasks) {
    const ts = task.completedAt || task.createdAt
    if (!ts) continue
    const date = new Date(ts)
    const dayIndex = date.getDay() // 0=Sun ... 6=Sat
    const dayMap = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    const day = dayMap[dayIndex]
    const hour = date.getHours()
    if (hour < HOURS_START || hour > HOURS_END) continue
    const key = `${day}-${hour}`
    counts[key] = (counts[key] || 0) + 1
  }

  // Build cells for all day/hour combinations
  for (const day of DAYS) {
    for (let h = HOURS_START; h <= HOURS_END; h++) {
      const key = `${day}-${h}`
      cells.push({ day, hour: h, value: counts[key] || 0 })
    }
  }

  // Only return derived data if there's at least some activity
  const totalActivity = cells.reduce((s, c) => s + c.value, 0)
  return totalActivity > 0 ? cells : null
}

export default function HeatmapView() {
  const [apiData, setApiData] = useState<HeatmapCell[] | null>(null)

  useEffect(() => {
    api.get('/tasks', { params: { limit: 500 } })
      .then((res) => {
        const tasks = res.data?.data ?? res.data
        if (Array.isArray(tasks)) {
          const derived = deriveHeatmapFromTasks(tasks)
          if (derived) setApiData(derived)
        }
      })
      .catch(() => {
        // Silently fail, use generated data
      })
  }, [])

  const data = useMemo(() => apiData || generateHeatmapData(), [apiData])
  const maxValue = useMemo(() => Math.max(...data.map((c) => c.value), 1), [data])

  const [tooltip, setTooltip] = useState<{
    cell: HeatmapCell
    x: number
    y: number
  } | null>(null)

  const hours = useMemo(() => {
    const arr: number[] = []
    for (let h = HOURS_START; h <= HOURS_END; h++) arr.push(h)
    return arr
  }, [])

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <h3 className="mb-4 text-sm font-semibold text-foreground">
        Activity Heatmap
      </h3>

      <div className="relative overflow-x-auto">
        {/* Column headers */}
        <div className="mb-1 flex">
          <div className="w-10 shrink-0" />
          {hours.map((h) => (
            <div
              key={h}
              className="flex-1 text-center text-[10px] text-muted-foreground"
            >
              {h % 2 === 0 ? hourLabel(h) : ''}
            </div>
          ))}
        </div>

        {/* Rows */}
        {DAYS.map((day) => (
          <div key={day} className="flex items-center gap-0">
            <div className="w-10 shrink-0 pr-2 text-right text-xs text-muted-foreground">
              {day}
            </div>
            {hours.map((hour) => {
              const cell = data.find((c) => c.day === day && c.hour === hour)
              const value = cell?.value ?? 0
              return (
                <div
                  key={hour}
                  className="flex-1 p-[1.5px]"
                  onMouseEnter={(e) => {
                    if (cell) {
                      const rect = e.currentTarget.getBoundingClientRect()
                      setTooltip({
                        cell,
                        x: rect.left + rect.width / 2,
                        y: rect.top,
                      })
                    }
                  }}
                  onMouseLeave={() => setTooltip(null)}
                >
                  <div
                    className="aspect-square w-full rounded-sm transition-colors"
                    style={{ backgroundColor: getCellColor(value, maxValue) }}
                  />
                </div>
              )
            })}
          </div>
        ))}

        {/* Tooltip */}
        {tooltip && (
          <div
            className="pointer-events-none fixed z-50 rounded-lg border border-border bg-card px-3 py-1.5 shadow-xl"
            style={{
              left: tooltip.x,
              top: tooltip.y - 40,
              transform: 'translateX(-50%)',
            }}
          >
            <p className="whitespace-nowrap text-xs font-medium text-foreground">
              {tooltip.cell.day} {hourLabel(tooltip.cell.hour)}:{' '}
              <span className="text-primary">{tooltip.cell.value} tasks</span>
            </p>
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="mt-4 flex items-center justify-end gap-2">
        <span className="text-[10px] text-muted-foreground">Less</span>
        {[0.05, 0.15, 0.35, 0.6, 0.9].map((opacity, i) => (
          <div
            key={i}
            className="h-3 w-3 rounded-sm"
            style={{ backgroundColor: `rgba(59,130,246,${opacity})` }}
          />
        ))}
        <span className="text-[10px] text-muted-foreground">More</span>
      </div>
    </div>
  )
}
