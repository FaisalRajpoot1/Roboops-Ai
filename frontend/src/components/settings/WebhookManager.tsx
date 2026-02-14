import { useState, useEffect, useCallback } from 'react'
import {
  Globe,
  Plus,
  Trash2,
  Zap,
  RefreshCw,
  CheckCircle,
  XCircle,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { showToast } from '@/components/common/Toast'
import api from '@/services/api'

// ── Types ────────────────────────────────────────────────────────────────

interface Webhook {
  id: string
  name: string
  url: string
  events: string[]
  enabled: boolean
  createdAt: string
  lastTriggered: string | null
  triggerCount: number
}

interface WebhookLogEntry {
  webhookName: string
  event: string
  timestamp: string
  status: 'success' | 'simulated'
  responseTime: number
}

// ── Constants ────────────────────────────────────────────────────────────

const EVENT_OPTIONS = [
  { key: 'critical_alert', label: 'Critical Alert' },
  { key: 'emergency_activated', label: 'Emergency Activated' },
  { key: 'task_failed', label: 'Task Failed' },
  { key: 'robot_offline', label: 'Robot Offline' },
  { key: 'sla_breach', label: 'SLA Breach' },
]

const PRESETS: { label: string; url: string }[] = [
  { label: 'Slack', url: 'https://hooks.slack.com/services/T00000/B00000/XXXXX' },
  { label: 'Teams', url: 'https://outlook.office.com/webhook/XXXXX' },
  { label: 'Discord', url: 'https://discord.com/api/webhooks/XXXXX' },
]

const EVENT_COLORS: Record<string, string> = {
  critical_alert: 'bg-red-500/20 text-red-400 border-red-500/30',
  emergency_activated: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
  task_failed: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
  robot_offline: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  sla_breach: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
}

// ── Component ────────────────────────────────────────────────────────────

export default function WebhookManager() {
  const [webhooks, setWebhooks] = useState<Webhook[]>([])
  const [triggerLog, setTriggerLog] = useState<WebhookLogEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [formName, setFormName] = useState('')
  const [formUrl, setFormUrl] = useState('')
  const [formEvents, setFormEvents] = useState<string[]>([])
  const [saving, setSaving] = useState(false)

  const fetchWebhooks = useCallback(async () => {
    try {
      const [whRes, logRes] = await Promise.all([
        api.get('/webhooks'),
        api.get('/webhooks/log'),
      ])
      if (whRes.data?.success) setWebhooks(whRes.data.data || [])
      if (logRes.data?.success) setTriggerLog(logRes.data.data || [])
    } catch {
      // Silent fail
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchWebhooks()
  }, [fetchWebhooks])

  const handleCreate = useCallback(async () => {
    if (!formName.trim() || !formUrl.trim() || formEvents.length === 0) {
      showToast('error', 'Name, URL, and at least one event are required')
      return
    }
    setSaving(true)
    try {
      const res = await api.post('/webhooks', {
        name: formName.trim(),
        url: formUrl.trim(),
        events: formEvents,
      })
      if (res.data?.success) {
        showToast('success', 'Webhook created')
        setFormName('')
        setFormUrl('')
        setFormEvents([])
        setShowForm(false)
        fetchWebhooks()
      }
    } catch {
      showToast('error', 'Failed to create webhook')
    } finally {
      setSaving(false)
    }
  }, [formName, formUrl, formEvents, fetchWebhooks])

  const handleDelete = useCallback(async (id: string) => {
    try {
      const res = await api.delete(`/webhooks/${id}`)
      if (res.data?.success) {
        showToast('success', 'Webhook deleted')
        setWebhooks((prev) => prev.filter((w) => w.id !== id))
      }
    } catch {
      showToast('error', 'Failed to delete webhook')
    }
  }, [])

  const handleToggle = useCallback(async (id: string) => {
    try {
      const res = await api.patch(`/webhooks/${id}/toggle`)
      if (res.data?.success) {
        setWebhooks((prev) =>
          prev.map((w) => (w.id === id ? { ...w, enabled: res.data.data.enabled } : w))
        )
      }
    } catch {
      showToast('error', 'Failed to toggle webhook')
    }
  }, [])

  const handleTest = useCallback(async (id: string) => {
    // Simulate by toggling twice (a visible way to "test")
    showToast('info', 'Test webhook triggered (simulated)')
    try {
      await api.patch(`/webhooks/${id}/toggle`)
      await api.patch(`/webhooks/${id}/toggle`)
      fetchWebhooks()
    } catch {
      // Silent
    }
  }, [fetchWebhooks])

  const toggleEvent = (eventKey: string) => {
    setFormEvents((prev) =>
      prev.includes(eventKey) ? prev.filter((e) => e !== eventKey) : [...prev, eventKey]
    )
  }

  const applyPreset = (preset: { label: string; url: string }) => {
    setFormName(preset.label + ' Notifications')
    setFormUrl(preset.url)
    setShowForm(true)
  }

  const formatEventLabel = (key: string) =>
    key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

  const truncateUrl = (url: string, maxLen = 40) =>
    url.length > maxLen ? url.slice(0, maxLen) + '...' : url

  const formatTime = (iso: string) => {
    const d = new Date(iso)
    return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  }

  return (
    <div className="bg-card border border-border rounded-lg p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
          <Globe className="h-5 w-5 text-primary" />
          Webhook Integrations
        </h2>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchWebhooks}
            className="flex items-center gap-1.5 text-xs text-primary hover:text-primary/80 transition-colors bg-primary/10 px-3 py-1.5 rounded-md"
          >
            <RefreshCw className="h-3 w-3" />
            Refresh
          </button>
          <button
            onClick={() => setShowForm(!showForm)}
            className="flex items-center gap-1.5 text-xs text-foreground bg-primary px-3 py-1.5 rounded-md hover:bg-primary/90 transition-colors"
          >
            <Plus className="h-3 w-3" />
            Add Webhook
          </button>
        </div>
      </div>

      {/* Presets */}
      <div className="flex items-center gap-2 mb-4">
        <span className="text-xs text-muted-foreground">Quick setup:</span>
        {PRESETS.map((preset) => (
          <button
            key={preset.label}
            onClick={() => applyPreset(preset)}
            className="px-2.5 py-1 text-xs rounded-md border border-border bg-secondary text-muted-foreground hover:text-foreground transition-colors"
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* Add Form */}
      {showForm && (
        <div className="mb-4 p-4 bg-background/50 border border-border rounded-lg space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Name</label>
              <input
                type="text"
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="e.g. Slack #alerts"
                className="w-full px-3 py-1.5 text-xs bg-background border border-border rounded-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">URL</label>
              <input
                type="text"
                value={formUrl}
                onChange={(e) => setFormUrl(e.target.value)}
                placeholder="https://hooks.example.com/..."
                className="w-full px-3 py-1.5 text-xs bg-background border border-border rounded-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1.5">Events</label>
            <div className="flex flex-wrap gap-2">
              {EVENT_OPTIONS.map((evt) => (
                <button
                  key={evt.key}
                  onClick={() => toggleEvent(evt.key)}
                  className={cn(
                    'px-2.5 py-1 text-xs rounded-md border transition-colors',
                    formEvents.includes(evt.key)
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-secondary text-muted-foreground border-border hover:text-foreground'
                  )}
                >
                  {evt.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              onClick={() => setShowForm(false)}
              className="px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleCreate}
              disabled={saving}
              className="flex items-center gap-1.5 px-4 py-1.5 text-xs bg-primary text-primary-foreground rounded-md hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              {saving ? <RefreshCw className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
              Save Webhook
            </button>
          </div>
        </div>
      )}

      {/* Webhook List */}
      {loading ? (
        <div className="flex items-center justify-center py-6">
          <RefreshCw className="h-4 w-4 animate-spin text-muted-foreground" />
          <span className="ml-2 text-sm text-muted-foreground">Loading webhooks...</span>
        </div>
      ) : webhooks.length === 0 ? (
        <div className="text-center py-6">
          <p className="text-sm text-muted-foreground">No webhooks configured</p>
        </div>
      ) : (
        <div className="space-y-2 mb-4">
          {webhooks.map((wh) => (
            <div
              key={wh.id}
              className={cn(
                'flex items-center justify-between p-3 rounded-lg border transition-colors',
                wh.enabled ? 'bg-background/50 border-border' : 'bg-secondary/30 border-border/50 opacity-60'
              )}
            >
              <div className="flex-1 min-w-0 mr-3">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-sm font-medium text-foreground">{wh.name}</span>
                  <span className="text-[10px] text-muted-foreground font-mono">
                    {truncateUrl(wh.url)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {wh.events.map((evt) => (
                    <span
                      key={evt}
                      className={cn(
                        'px-1.5 py-0.5 rounded text-[10px] border',
                        EVENT_COLORS[evt] || 'bg-gray-500/20 text-gray-400 border-gray-500/30'
                      )}
                    >
                      {formatEventLabel(evt)}
                    </span>
                  ))}
                  {wh.triggerCount > 0 && (
                    <span className="text-[10px] text-muted-foreground ml-1">
                      Triggered {wh.triggerCount}x
                    </span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => handleTest(wh.id)}
                  className="p-1.5 rounded hover:bg-secondary transition-colors text-muted-foreground hover:text-primary"
                  title="Test webhook"
                >
                  <Zap className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => handleToggle(wh.id)}
                  className="p-1.5 rounded hover:bg-secondary transition-colors"
                  title={wh.enabled ? 'Disable' : 'Enable'}
                >
                  {wh.enabled ? (
                    <ToggleRight className="h-4 w-4 text-green-400" />
                  ) : (
                    <ToggleLeft className="h-4 w-4 text-muted-foreground" />
                  )}
                </button>
                <button
                  onClick={() => handleDelete(wh.id)}
                  className="p-1.5 rounded hover:bg-red-500/10 transition-colors text-muted-foreground hover:text-red-400"
                  title="Delete webhook"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Trigger Log */}
      {triggerLog.length > 0 && (
        <div>
          <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-2">
            Recent Triggers
          </h3>
          <div className="space-y-1">
            {triggerLog.slice(0, 5).map((log, i) => (
              <div
                key={`${log.timestamp}-${i}`}
                className="flex items-center justify-between px-3 py-1.5 bg-background/30 rounded text-xs"
              >
                <div className="flex items-center gap-2">
                  {log.status === 'success' ? (
                    <CheckCircle className="h-3 w-3 text-green-400" />
                  ) : (
                    <XCircle className="h-3 w-3 text-yellow-400" />
                  )}
                  <span className="text-foreground">{log.webhookName}</span>
                  <span className="text-muted-foreground">{formatEventLabel(log.event)}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-muted-foreground font-mono">{log.responseTime}ms</span>
                  <span className="text-muted-foreground">{formatTime(log.timestamp)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
