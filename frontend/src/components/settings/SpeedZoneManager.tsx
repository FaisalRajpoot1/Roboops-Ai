import { useState, useEffect, useCallback } from 'react'
import {
  Gauge,
  Plus,
  Trash2,
  RefreshCw,
  MapPin,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { showToast } from '@/components/common/Toast'
import api from '@/services/api'

// ── Types ────────────────────────────────────────────────────────────────

interface SpeedZone {
  id: string
  name: string
  floor: number
  x: number
  y: number
  radius: number
  maxSpeed: number
  reason: string
}

// ── Floor badge helper ──────────────────────────────────────────────────

const floorColors: Record<number, string> = {
  1: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  2: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
  3: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
}

function FloorBadge({ floor }: { floor: number }) {
  return (
    <span className={cn(
      'inline-flex items-center px-2 py-0.5 rounded text-xs font-medium border',
      floorColors[floor] || 'bg-secondary text-muted-foreground border-border'
    )}>
      F{floor}
    </span>
  )
}

// ── Speed indicator ─────────────────────────────────────────────────────

function SpeedIndicator({ maxSpeed }: { maxSpeed: number }) {
  // Map speed 0.1 - 1.0 to color
  const pct = Math.min(1, Math.max(0, (maxSpeed - 0.1) / 0.9))
  const color = pct < 0.3 ? 'bg-red-400' : pct < 0.6 ? 'bg-yellow-400' : 'bg-green-400'
  const textColor = pct < 0.3 ? 'text-red-400' : pct < 0.6 ? 'text-yellow-400' : 'text-green-400'

  return (
    <div className="flex items-center gap-2">
      <div className="w-16 h-2 bg-secondary rounded-full overflow-hidden">
        <div
          className={cn('h-full rounded-full transition-all', color)}
          style={{ width: `${pct * 100}%` }}
        />
      </div>
      <span className={cn('text-xs font-mono font-medium', textColor)}>
        {maxSpeed.toFixed(1)} m/s
      </span>
    </div>
  )
}

// ── Main Component ──────────────────────────────────────────────────────

export default function SpeedZoneManager() {
  const [zones, setZones] = useState<SpeedZone[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)

  // Form state
  const [formName, setFormName] = useState('')
  const [formFloor, setFormFloor] = useState(1)
  const [formReason, setFormReason] = useState('')
  const [formRadius, setFormRadius] = useState(4)
  const [formMaxSpeed, setFormMaxSpeed] = useState(0.3)

  const fetchZones = useCallback(async () => {
    try {
      const res = await api.get('/robots/speed-zones')
      const data = res.data?.data ?? res.data
      setZones(Array.isArray(data) ? data : [])
    } catch {
      // silent
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchZones()
    const interval = setInterval(fetchZones, 15000)
    return () => clearInterval(interval)
  }, [fetchZones])

  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/robots/speed-zones/${id}`)
      setZones((prev) => prev.filter((z) => z.id !== id))
      showToast('success', 'Speed zone removed')
    } catch {
      showToast('error', 'Failed to remove speed zone')
    }
  }

  const handleAdd = async () => {
    if (!formName.trim()) {
      showToast('error', 'Zone name is required')
      return
    }
    try {
      const res = await api.post('/robots/speed-zones', {
        name: formName.trim(),
        floor: formFloor,
        x: Math.round(Math.random() * 40 + 5),
        y: Math.round(Math.random() * 20 + 5),
        radius: formRadius,
        maxSpeed: formMaxSpeed,
        reason: formReason.trim(),
      })
      const newZone = res.data?.data ?? res.data
      setZones((prev) => [...prev, newZone])
      setFormName('')
      setFormReason('')
      setFormRadius(4)
      setFormMaxSpeed(0.3)
      setShowForm(false)
      showToast('success', 'Speed zone added')
    } catch {
      showToast('error', 'Failed to add speed zone')
    }
  }

  return (
    <div className="bg-card border border-border rounded-lg p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
          <Gauge className="h-5 w-5 text-yellow-400" />
          Speed Limit Zones
        </h2>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {zones.length} zone{zones.length !== 1 ? 's' : ''} configured
          </span>
          <button
            onClick={fetchZones}
            className="p-1.5 rounded-md hover:bg-secondary transition-colors"
            title="Refresh"
          >
            <RefreshCw className={cn('h-3.5 w-3.5 text-muted-foreground', loading && 'animate-spin')} />
          </button>
        </div>
      </div>

      {/* Zone List */}
      <div className="space-y-2 mb-4">
        {zones.length === 0 && !loading && (
          <p className="text-sm text-muted-foreground text-center py-4">No speed zones configured</p>
        )}
        {zones.map((zone) => (
          <div
            key={zone.id}
            className="flex items-center justify-between p-3 rounded-lg border bg-yellow-500/5 border-yellow-500/15 transition-all"
          >
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <MapPin className="h-3.5 w-3.5 text-yellow-400 flex-shrink-0" />
                <span className="text-sm font-medium text-foreground truncate">{zone.name}</span>
                <FloorBadge floor={zone.floor} />
              </div>
              <div className="flex items-center gap-4 ml-5">
                <SpeedIndicator maxSpeed={zone.maxSpeed} />
                <span className="text-xs text-muted-foreground">Radius: {zone.radius}m</span>
                {zone.reason && (
                  <span className="text-xs text-muted-foreground truncate">{zone.reason}</span>
                )}
              </div>
            </div>
            <button
              onClick={() => handleDelete(zone.id)}
              className="p-1 rounded hover:bg-destructive/20 text-muted-foreground hover:text-destructive transition-colors flex-shrink-0 ml-3"
              title="Delete zone"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Add Zone Form */}
      {showForm ? (
        <div className="border border-border rounded-lg p-4 bg-background/50 space-y-3">
          <p className="text-sm font-medium text-foreground">Add Speed Zone</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Zone name"
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <select
              value={formFloor}
              onChange={(e) => setFormFloor(Number(e.target.value))}
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value={1}>Floor 1 - Patient Care</option>
              <option value={2}>Floor 2 - Surgery &amp; Imaging</option>
              <option value={3}>Floor 3 - Admin &amp; Storage</option>
            </select>
          </div>
          <input
            type="text"
            placeholder="Reason (optional)"
            value={formReason}
            onChange={(e) => setFormReason(e.target.value)}
            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-muted-foreground">Max Speed</label>
                <span className="text-xs font-mono text-foreground">{formMaxSpeed.toFixed(1)} m/s</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={1.0}
                step={0.05}
                value={formMaxSpeed}
                onChange={(e) => setFormMaxSpeed(Number(e.target.value))}
                className="w-full accent-primary"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs text-muted-foreground">Radius</label>
                <span className="text-xs font-mono text-foreground">{formRadius}m</span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                step={0.5}
                value={formRadius}
                onChange={(e) => setFormRadius(Number(e.target.value))}
                className="w-full accent-primary"
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleAdd}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Speed Zone
            </button>
            <button
              onClick={() => setShowForm(false)}
              className="px-3 py-1.5 rounded-md text-xs text-muted-foreground hover:bg-secondary transition-colors"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => setShowForm(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-primary/10 text-primary hover:bg-primary/20 transition-colors border border-primary/20"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Speed Zone
        </button>
      )}
    </div>
  )
}
