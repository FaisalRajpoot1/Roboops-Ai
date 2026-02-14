import { useState, useCallback } from 'react'
import { Navigation, Loader2, MapPin, Clock, AlertTriangle, CheckCircle2, Route } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'
import { cn } from '@/lib/utils'
import api from '@/services/api'

// ── Types ─────────────────────────────────────────────────────────────────

interface RouteOption {
  name: string
  waypoints: Array<{ x: number; y: number }>
  distance: number
  estimatedTime: number
  congestionLevel: 'low' | 'medium' | 'high'
}

// ── Constants ─────────────────────────────────────────────────────────────

const LOCATIONS = [
  'Room 101', 'Room 102', 'Room 103', 'Room 104', 'Room 105',
  'Room 106', 'Room 107', 'Room 108', 'Room 109', 'Room 110',
  'Pharmacy', 'Laboratory', 'Nurse Station', 'Emergency Ward',
  'Operating Room', 'Radiology', 'Cafeteria', 'Supply Storage',
]

// ── Helpers ───────────────────────────────────────────────────────────────

function getCongestionStyle(level: string): { bg: string; text: string; label: string } {
  switch (level) {
    case 'low':
      return { bg: 'bg-green-500/15 border-green-500/20', text: 'text-green-400', label: 'Low' }
    case 'medium':
      return { bg: 'bg-yellow-500/15 border-yellow-500/20', text: 'text-yellow-400', label: 'Medium' }
    case 'high':
      return { bg: 'bg-red-500/15 border-red-500/20', text: 'text-red-400', label: 'High' }
    default:
      return { bg: 'bg-secondary border-border', text: 'text-muted-foreground', label: level }
  }
}

function getRouteColor(index: number, congestion: string): string {
  if (index === 0) return '#22c55e'
  if (congestion === 'high') return '#ef4444'
  return '#eab308'
}

function getRouteBarColor(index: number, congestion: string): string {
  if (index === 0) return '#22c55e'
  if (congestion === 'high') return '#ef4444'
  return '#eab308'
}

// ── Component ─────────────────────────────────────────────────────────────

export default function RouteOptimizer() {
  const [fromLocation, setFromLocation] = useState('')
  const [toLocation, setToLocation] = useState('')
  const [routes, setRoutes] = useState<RouteOption[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const calculateRoutes = useCallback(async () => {
    if (!fromLocation || !toLocation) return
    if (fromLocation === toLocation) {
      setError('From and To locations must be different')
      return
    }

    setLoading(true)
    setError(null)
    try {
      const response = await api.post('/robots/calculate-route', {
        fromLocation,
        toLocation,
        floor: 1,
      })
      const data = response.data?.data ?? response.data
      if (Array.isArray(data)) {
        setRoutes(data)
      }
    } catch (err) {
      console.error('Failed to calculate routes:', err)
      setError('Failed to calculate routes')
    } finally {
      setLoading(false)
    }
  }, [fromLocation, toLocation])

  const chartData = routes.map((r, i) => ({
    name: r.name,
    distance: Math.round(r.distance * 10) / 10,
    fill: getRouteBarColor(i, r.congestionLevel),
  }))

  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-2 px-4 py-3 border-b border-border/50 bg-secondary/30">
        <Navigation className="h-4 w-4 text-blue-400" />
        <span className="text-sm font-semibold text-foreground">Route Optimizer</span>
      </div>

      {/* Input */}
      <div className="p-3 space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider mb-1 block">
              From
            </label>
            <select
              value={fromLocation}
              onChange={(e) => setFromLocation(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-md text-xs bg-secondary border border-border text-foreground focus:outline-none focus:border-primary/50"
            >
              <option value="">Select location</option>
              {LOCATIONS.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider mb-1 block">
              To
            </label>
            <select
              value={toLocation}
              onChange={(e) => setToLocation(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-md text-xs bg-secondary border border-border text-foreground focus:outline-none focus:border-primary/50"
            >
              <option value="">Select location</option>
              {LOCATIONS.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          onClick={calculateRoutes}
          disabled={loading || !fromLocation || !toLocation}
          className={cn(
            'w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium transition-all duration-150 border',
            loading || !fromLocation || !toLocation
              ? 'opacity-50 cursor-not-allowed bg-secondary text-muted-foreground border-border'
              : 'bg-blue-500/10 text-blue-400 border-blue-500/20 hover:bg-blue-500/20 hover:border-blue-500/40'
          )}
        >
          {loading ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : (
            <Route className="h-3 w-3" />
          )}
          {loading ? 'Calculating...' : 'Calculate Routes'}
        </button>

        {/* Error */}
        {error && (
          <div className="flex items-center gap-1.5 text-xs text-red-400">
            <AlertTriangle className="h-3 w-3" />
            {error}
          </div>
        )}

        {/* Loading skeleton */}
        {loading && (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="p-2.5 rounded-md bg-secondary/30 animate-pulse"
              >
                <div className="h-3 w-24 rounded bg-secondary mb-2" />
                <div className="h-2 w-40 rounded bg-secondary" />
              </div>
            ))}
          </div>
        )}

        {/* Results */}
        {!loading && routes.length > 0 && (
          <div className="space-y-2">
            {routes.map((route, index) => {
              const congestion = getCongestionStyle(route.congestionLevel)
              const borderColor = getRouteColor(index, route.congestionLevel)

              return (
                <div
                  key={route.name}
                  className="relative p-2.5 rounded-md bg-secondary/20 hover:bg-secondary/40 transition-colors border-l-2"
                  style={{ borderLeftColor: borderColor }}
                >
                  {/* Recommended badge */}
                  {index === 0 && (
                    <span className="absolute top-1.5 right-1.5 flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-green-500/15 border border-green-500/20">
                      <CheckCircle2 className="h-2.5 w-2.5 text-green-400" />
                      <span className="text-[9px] font-semibold text-green-400">
                        Recommended
                      </span>
                    </span>
                  )}

                  {/* Route name */}
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="text-xs font-semibold text-foreground">
                      {route.name}
                    </span>
                  </div>

                  {/* Stats */}
                  <div className="flex items-center gap-3 text-[10px]">
                    <span className="flex items-center gap-1 text-muted-foreground">
                      <MapPin className="h-3 w-3" />
                      {route.distance.toFixed(1)} units
                    </span>
                    <span className="flex items-center gap-1 text-muted-foreground">
                      <Clock className="h-3 w-3" />
                      ~{route.estimatedTime}s
                    </span>
                    <span
                      className={cn(
                        'flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[9px] font-medium',
                        congestion.bg,
                        congestion.text
                      )}
                    >
                      {congestion.label}
                    </span>
                    <span className="text-muted-foreground">
                      {route.waypoints.length} waypoints
                    </span>
                  </div>
                </div>
              )
            })}

            {/* Distance comparison chart */}
            {chartData.length > 0 && (
              <div className="pt-2 border-t border-border/50">
                <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider mb-2 block">
                  Distance Comparison
                </span>
                <div className="h-24">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} layout="vertical" margin={{ left: 0, right: 10, top: 0, bottom: 0 }}>
                      <XAxis type="number" hide />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={80}
                        tick={{ fontSize: 10, fill: '#a1a1aa' }}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#1c1c1e',
                          border: '1px solid #2c2c2e',
                          borderRadius: '6px',
                          fontSize: '11px',
                        }}
                        formatter={(value: number) => [`${value} units`, 'Distance']}
                      />
                      <Bar dataKey="distance" radius={[0, 4, 4, 0]}>
                        {chartData.map((entry, i) => (
                          <Cell key={i} fill={entry.fill} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Empty state */}
        {!loading && !error && routes.length === 0 && (
          <div className="text-center py-4">
            <Navigation className="h-6 w-6 text-muted-foreground/50 mx-auto mb-1.5" />
            <p className="text-[10px] text-muted-foreground">
              Select locations and calculate routes
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
