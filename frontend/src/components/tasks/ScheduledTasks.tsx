import { useState, useEffect, useCallback } from 'react'
import {
  CalendarClock,
  Plus,
  Trash2,
  RefreshCw,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'
import { HOSPITAL_LOCATIONS, PRIORITY_LEVELS } from '@/utils/constants'
import { showToast } from '@/components/common/Toast'

interface ScheduledTask {
  id: string
  name: string
  taskType: string
  pickupLocation: string
  deliveryLocation: string
  priority: string
  intervalTicks: number
  nextRunTick: number
  enabled: boolean
  createdAt: string
}

const TASK_TYPE_OPTIONS = [
  { value: 'medication', label: 'Medication' },
  { value: 'lab_sample', label: 'Lab Sample' },
  { value: 'supplies', label: 'Supplies' },
  { value: 'equipment', label: 'Equipment' },
  { value: 'linen', label: 'Linen' },
  { value: 'food', label: 'Food' },
  { value: 'waste', label: 'Waste' },
]

const INTERVAL_OPTIONS = [
  { value: 1800, label: 'Every 1h' },
  { value: 3600, label: 'Every 2h' },
  { value: 7200, label: 'Every 4h' },
  { value: 14400, label: 'Every 8h' },
  { value: 21600, label: 'Every 12h' },
  { value: 43200, label: 'Every 24h' },
]

const TYPE_BADGE_COLORS: Record<string, string> = {
  medication: 'bg-pink-500/15 text-pink-400',
  lab_sample: 'bg-purple-500/15 text-purple-400',
  supplies: 'bg-blue-500/15 text-blue-400',
  equipment: 'bg-orange-500/15 text-orange-400',
  linen: 'bg-cyan-500/15 text-cyan-400',
  food: 'bg-green-500/15 text-green-400',
  waste: 'bg-gray-500/15 text-gray-400',
}

function ticksToHumanInterval(ticks: number): string {
  const hours = ticks / 1800
  if (hours < 1) return `${Math.round(ticks / 30)}m`
  if (hours === 1) return '1h'
  return `${Math.round(hours)}h`
}

const initialForm = {
  name: '',
  taskType: 'medication',
  pickupLocation: '',
  deliveryLocation: '',
  priority: 'medium',
  intervalTicks: 7200,
}

export default function ScheduledTasks() {
  const [schedules, setSchedules] = useState<ScheduledTask[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(initialForm)
  const [submitting, setSubmitting] = useState(false)

  const fetchSchedules = useCallback(async () => {
    try {
      const res = await api.get('/tasks/scheduled')
      if (res.data?.success && Array.isArray(res.data.data)) {
        setSchedules(res.data.data)
      }
    } catch {
      // silent
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchSchedules()
    const interval = setInterval(fetchSchedules, 10_000)
    return () => clearInterval(interval)
  }, [fetchSchedules])

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim() || !form.pickupLocation || !form.deliveryLocation) {
      showToast('error', 'Please fill in all required fields')
      return
    }
    if (form.pickupLocation === form.deliveryLocation) {
      showToast('error', 'Pickup and delivery must be different')
      return
    }

    setSubmitting(true)
    try {
      await api.post('/tasks/scheduled', {
        name: form.name.trim(),
        taskType: form.taskType,
        pickupLocation: form.pickupLocation,
        deliveryLocation: form.deliveryLocation,
        priority: form.priority,
        intervalTicks: form.intervalTicks,
      })
      showToast('success', 'Schedule created')
      setForm(initialForm)
      setShowForm(false)
      await fetchSchedules()
    } catch {
      showToast('error', 'Failed to create schedule')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete(id: string) {
    try {
      await api.delete(`/tasks/scheduled/${id}`)
      showToast('success', 'Schedule deleted')
      await fetchSchedules()
    } catch {
      showToast('error', 'Failed to delete schedule')
    }
  }

  async function handleToggle(id: string) {
    try {
      await api.patch(`/tasks/scheduled/${id}/toggle`)
      await fetchSchedules()
    } catch {
      showToast('error', 'Failed to toggle schedule')
    }
  }

  const inputClasses =
    'w-full rounded-md bg-secondary border border-border text-foreground text-sm px-3 py-2 focus:outline-none focus:ring-2 focus:ring-ring focus:border-transparent transition-colors placeholder:text-muted-foreground'

  return (
    <div className="bg-card border border-border rounded-lg p-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
          <CalendarClock className="h-5 w-5 text-primary" />
          Scheduled Tasks
        </h2>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchSchedules}
            className="flex items-center gap-1.5 text-xs text-primary hover:text-primary/80 transition-colors bg-primary/10 px-3 py-1.5 rounded-md"
          >
            <RefreshCw className="h-3 w-3" />
            Refresh
          </button>
          <button
            onClick={() => setShowForm(!showForm)}
            className={cn(
              'flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-md transition-colors border',
              showForm
                ? 'bg-secondary text-muted-foreground border-border'
                : 'bg-primary text-primary-foreground border-primary hover:bg-primary/90'
            )}
          >
            {showForm ? (
              <>
                <ChevronUp className="h-3 w-3" />
                Cancel
              </>
            ) : (
              <>
                <Plus className="h-3 w-3" />
                Add Schedule
              </>
            )}
          </button>
        </div>
      </div>

      {/* Inline Form */}
      {showForm && (
        <form
          onSubmit={handleCreate}
          className="mb-4 p-4 rounded-lg border border-border bg-background/50 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Name *</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g., Morning Meds Round"
                className={inputClasses}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Task Type</label>
              <select
                value={form.taskType}
                onChange={(e) => setForm((p) => ({ ...p, taskType: e.target.value }))}
                className={inputClasses}
              >
                {TASK_TYPE_OPTIONS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Pickup *</label>
              <select
                value={form.pickupLocation}
                onChange={(e) => setForm((p) => ({ ...p, pickupLocation: e.target.value }))}
                className={inputClasses}
              >
                <option value="">Select location</option>
                {HOSPITAL_LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Delivery *</label>
              <select
                value={form.deliveryLocation}
                onChange={(e) => setForm((p) => ({ ...p, deliveryLocation: e.target.value }))}
                className={inputClasses}
              >
                <option value="">Select location</option>
                {HOSPITAL_LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value }))}
                className={inputClasses}
              >
                {PRIORITY_LEVELS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Interval</label>
              <select
                value={form.intervalTicks}
                onChange={(e) => setForm((p) => ({ ...p, intervalTicks: Number(e.target.value) }))}
                className={inputClasses}
              >
                {INTERVAL_OPTIONS.map((i) => (
                  <option key={i.value} value={i.value}>
                    {i.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {submitting ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              Create Schedule
            </button>
          </div>
        </form>
      )}

      {/* List */}
      {loading ? (
        <div className="flex items-center justify-center py-8">
          <RefreshCw className="h-5 w-5 animate-spin text-muted-foreground" />
          <span className="ml-2 text-sm text-muted-foreground">Loading schedules...</span>
        </div>
      ) : schedules.length === 0 ? (
        <div className="text-center py-8">
          <p className="text-sm text-muted-foreground">No scheduled tasks yet.</p>
          <p className="text-xs text-muted-foreground mt-1">
            Create a schedule to automate recurring deliveries.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {schedules.map((s) => (
            <div
              key={s.id}
              className={cn(
                'flex items-center justify-between p-3 rounded-lg border transition-colors',
                s.enabled
                  ? 'border-border bg-background/50'
                  : 'border-border/50 bg-secondary/30 opacity-60'
              )}
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-medium text-foreground truncate">
                    {s.name}
                  </span>
                  <span
                    className={cn(
                      'text-[10px] font-semibold px-1.5 py-0.5 rounded-full uppercase',
                      TYPE_BADGE_COLORS[s.taskType] || 'bg-secondary text-muted-foreground'
                    )}
                  >
                    {s.taskType.replace('_', ' ')}
                  </span>
                  <span className="text-[10px] text-muted-foreground">
                    Every {ticksToHumanInterval(s.intervalTicks)}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5 truncate">
                  {s.pickupLocation} &rarr; {s.deliveryLocation}
                </p>
              </div>

              <div className="flex items-center gap-2 ml-3 shrink-0">
                {/* Toggle */}
                <button
                  onClick={() => handleToggle(s.id)}
                  className={cn(
                    'relative inline-flex h-5 w-9 items-center rounded-full transition-all duration-300',
                    s.enabled ? 'bg-primary' : 'bg-secondary'
                  )}
                  title={s.enabled ? 'Disable' : 'Enable'}
                >
                  <span
                    className={cn(
                      'inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-all duration-300',
                      s.enabled ? 'translate-x-4.5' : 'translate-x-0.5'
                    )}
                  />
                </button>

                {/* Delete */}
                <button
                  onClick={() => handleDelete(s.id)}
                  className="p-1.5 rounded-md text-muted-foreground hover:text-red-400 hover:bg-red-400/10 transition-colors"
                  title="Delete schedule"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
