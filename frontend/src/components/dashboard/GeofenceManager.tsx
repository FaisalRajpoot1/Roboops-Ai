import { useState, useEffect, useCallback } from 'react'
import {
  ShieldOff,
  Plus,
  Trash2,
  ToggleLeft,
  ToggleRight,
  AlertTriangle,
  MapPin,
  RefreshCw,
  Bot,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { showToast } from '@/components/common/Toast'
import api from '@/services/api'

// ── Types ────────────────────────────────────────────────────────────────

interface RestrictedZone {
  id: string
  name: string
  floor: number
  x: number
  y: number
  radius: number
  reason: string
  activeHours?: string
  enabled: boolean
}

interface GeofenceViolation {
  robotId: string
  robotName: string
  zoneId: string
  zoneName: string
  timestamp: string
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

// ── Main Component ──────────────────────────────────────────────────────

export default function GeofenceManager() {
  const [zones, setZones] = useState<RestrictedZone[]>([])
  const [violations, setViolations] = useState<GeofenceViolation[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)

  // Form state
  const [formName, setFormName] = useState('')
  const [formFloor, setFormFloor] = useState(1)
  const [formReason, setFormReason] = useState('')
  const [formRadius, setFormRadius] = useState(3)

  const fetchZones = useCallback(async () => {
    try {
      const res = await api.get('/robots/zones')
      const data = res.data?.data ?? res.data
      setZones(data.zones || [])
      setViolations(data.violations || [])
    } catch {
      // silent
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchZones()
    const interval = setInterval(fetchZones, 10000)
    return () => clearInterval(interval)
  }, [fetchZones])

  const handleToggle = async (id: string) => {
    try {
      const res = await api.patch(`/robots/zones/${id}/toggle`)
      const updated = res.data?.data ?? res.data
      setZones((prev) => prev.map((z) => (z.id === id ? { ...z, enabled: updated.enabled } : z)))
      showToast('success', `Zone ${updated.enabled ? 'enabled' : 'disabled'}`)
    } catch {
      showToast('error', 'Failed to toggle zone')
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/robots/zones/${id}`)
      setZones((prev) => prev.filter((z) => z.id !== id))
      showToast('success', 'Zone removed')
    } catch {
      showToast('error', 'Failed to remove zone')
    }
  }

  const handleAdd = async () => {
    if (!formName.trim()) {
      showToast('error', 'Zone name is required')
      return
    }
    try {
      const res = await api.post('/robots/zones', {
        name: formName.trim(),
        floor: formFloor,
        x: Math.round(Math.random() * 40 + 5),
        y: Math.round(Math.random() * 20 + 5),
        radius: formRadius,
        reason: formReason.trim(),
      })
      const newZone = res.data?.data ?? res.data
      setZones((prev) => [...prev, newZone])
      setFormName('')
      setFormReason('')
      setFormRadius(3)
      setShowForm(false)
      showToast('success', 'Restricted zone added')
    } catch {
      showToast('error', 'Failed to add zone')
    }
  }

  const activeCount = zones.filter((z) => z.enabled).length

  return (
    <div className="bg-card border border-border rounded-lg p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
          <ShieldOff className="h-5 w-5 text-red-400" />
          Geofencing &amp; Restricted Zones
        </h2>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {activeCount} zone{activeCount !== 1 ? 's' : ''} active, {violations.length} violation{violations.length !== 1 ? 's' : ''} today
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
          <p className="text-sm text-muted-foreground text-center py-4">No restricted zones configured</p>
        )}
        {zones.map((zone) => (
          <div
            key={zone.id}
            className={cn(
              'flex items-center justify-between p-3 rounded-lg border transition-all',
              zone.enabled
                ? 'bg-red-500/5 border-red-500/20'
                : 'bg-secondary/30 border-border opacity-60'
            )}
          >
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <MapPin className="h-3.5 w-3.5 text-red-400 flex-shrink-0" />
                <span className="text-sm font-medium text-foreground truncate">{zone.name}</span>
                <FloorBadge floor={zone.floor} />
              </div>
              <div className="flex items-center gap-3 text-xs text-muted-foreground ml-5">
                <span>Radius: {zone.radius}m</span>
                {zone.reason && <span className="truncate">{zone.reason}</span>}
              </div>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0 ml-3">
              <button
                onClick={() => handleToggle(zone.id)}
                className="p-1 rounded hover:bg-secondary transition-colors"
                title={zone.enabled ? 'Disable zone' : 'Enable zone'}
              >
                {zone.enabled ? (
                  <ToggleRight className="h-5 w-5 text-green-400" />
                ) : (
                  <ToggleLeft className="h-5 w-5 text-muted-foreground" />
                )}
              </button>
              <button
                onClick={() => handleDelete(zone.id)}
                className="p-1 rounded hover:bg-destructive/20 text-muted-foreground hover:text-destructive transition-colors"
                title="Delete zone"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add Zone Form */}
      {showForm ? (
        <div className="border border-border rounded-lg p-4 mb-4 bg-background/50 space-y-3">
          <p className="text-sm font-medium text-foreground">Add Restricted Zone</p>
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
          <div className="flex items-center gap-2">
            <button
              onClick={handleAdd}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Zone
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
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-primary/10 text-primary hover:bg-primary/20 transition-colors border border-primary/20 mb-4"
        >
          <Plus className="h-3.5 w-3.5" />
          Add Zone
        </button>
      )}

      {/* Recent Violations */}
      {violations.length > 0 && (
        <div>
          <h3 className="text-sm font-medium text-foreground flex items-center gap-1.5 mb-2">
            <AlertTriangle className="h-4 w-4 text-yellow-400" />
            Recent Violations
          </h3>
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {violations.slice(0, 10).map((v, i) => (
              <div
                key={`${v.robotId}-${v.zoneId}-${i}`}
                className="flex items-center justify-between py-1.5 px-2 rounded bg-yellow-500/5 border border-yellow-500/10"
              >
                <div className="flex items-center gap-2 text-xs min-w-0">
                  <Bot className="h-3.5 w-3.5 text-yellow-400 flex-shrink-0" />
                  <span className="font-medium text-foreground">{v.robotName}</span>
                  <span className="text-muted-foreground truncate">entered {v.zoneName}</span>
                </div>
                <span className="text-xs text-muted-foreground flex-shrink-0 ml-2">
                  {new Date(v.timestamp).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
