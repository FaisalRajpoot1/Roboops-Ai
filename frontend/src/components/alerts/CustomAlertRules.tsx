import { useState, useEffect, useCallback } from 'react'
import {
  Plus,
  Trash2,
  ToggleLeft,
  ToggleRight,
  ShieldAlert,
  AlertTriangle,
  Info,
  Clock,
  Sliders,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import api from '@/services/api'

interface CustomAlertRule {
  id: string
  name: string
  metric: string
  condition: string
  threshold: number
  severity: 'info' | 'warning' | 'critical'
  enabled: boolean
  createdAt: string
  lastTriggered?: string | null
}

const METRICS = [
  { value: 'battery_level', label: 'Battery Level (%)' },
  { value: 'task_queue_length', label: 'Task Queue Length' },
  { value: 'robot_idle_time', label: 'Robot Idle Time (min)' },
  { value: 'failed_tasks_count', label: 'Failed Tasks Count' },
  { value: 'avg_delivery_time', label: 'Average Delivery Time (min)' },
]

const CONDITIONS = [
  { value: 'less_than', label: 'Less than' },
  { value: 'greater_than', label: 'Greater than' },
  { value: 'equals', label: 'Equals' },
]

const SEVERITY_CONFIG = {
  critical: {
    border: 'border-red-500/40',
    bg: 'bg-red-500/5',
    badge: 'bg-red-500/15 text-red-400 border-red-500/30',
    icon: ShieldAlert,
    iconColor: 'text-red-400',
  },
  warning: {
    border: 'border-yellow-500/40',
    bg: 'bg-yellow-500/5',
    badge: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30',
    icon: AlertTriangle,
    iconColor: 'text-yellow-400',
  },
  info: {
    border: 'border-blue-500/40',
    bg: 'bg-blue-500/5',
    badge: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
    icon: Info,
    iconColor: 'text-blue-400',
  },
}

const STORAGE_KEY = 'roboops_custom_alert_rules'

function generateMockLastTriggered(): string | null {
  const rand = Math.random()
  if (rand > 0.4) {
    const minutesAgo = Math.floor(Math.random() * 120) + 1
    return new Date(Date.now() - minutesAgo * 60000).toISOString()
  }
  return null
}

export default function CustomAlertRules() {
  const [rules, setRules] = useState<CustomAlertRule[]>([])
  const [showForm, setShowForm] = useState(false)
  const [formData, setFormData] = useState({
    name: '',
    metric: 'battery_level',
    condition: 'less_than',
    threshold: 20,
    severity: 'warning' as 'info' | 'warning' | 'critical',
  })

  // Load rules from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) {
        setRules(JSON.parse(stored))
      }
    } catch {
      // ignore parse errors
    }
  }, [])

  // Persist rules to localStorage and sync to server
  const persistRules = useCallback((updated: CustomAlertRule[]) => {
    setRules(updated)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
    // Fire-and-forget sync to backend
    api.post('/alerts/rules', updated).catch(() => {})
  }, [])

  const handleAddRule = () => {
    if (!formData.name.trim()) return

    const newRule: CustomAlertRule = {
      id: `rule-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: formData.name.trim(),
      metric: formData.metric,
      condition: formData.condition,
      threshold: formData.threshold,
      severity: formData.severity,
      enabled: true,
      createdAt: new Date().toISOString(),
      lastTriggered: generateMockLastTriggered(),
    }

    persistRules([...rules, newRule])
    setFormData({ name: '', metric: 'battery_level', condition: 'less_than', threshold: 20, severity: 'warning' })
    setShowForm(false)
  }

  const handleToggle = (id: string) => {
    const updated = rules.map(r =>
      r.id === id ? { ...r, enabled: !r.enabled } : r
    )
    persistRules(updated)
  }

  const handleDelete = (id: string) => {
    persistRules(rules.filter(r => r.id !== id))
  }

  const formatCondition = (condition: string): string => {
    return CONDITIONS.find(c => c.value === condition)?.label || condition
  }

  const formatMetric = (metric: string): string => {
    return METRICS.find(m => m.value === metric)?.label || metric
  }

  const formatTimestamp = (ts: string | null | undefined): string => {
    if (!ts) return 'Never'
    const diff = Date.now() - new Date(ts).getTime()
    const mins = Math.floor(diff / 60000)
    if (mins < 1) return 'Just now'
    if (mins < 60) return `${mins}m ago`
    const hours = Math.floor(mins / 60)
    if (hours < 24) return `${hours}h ago`
    return `${Math.floor(hours / 24)}d ago`
  }

  return (
    <div className="rounded-xl border border-border bg-card p-5 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center">
            <Sliders className="h-4.5 w-4.5 text-primary" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-foreground">Custom Alert Rules</h3>
            <p className="text-xs text-muted-foreground">
              {rules.length} rule{rules.length !== 1 ? 's' : ''} configured
            </p>
          </div>
        </div>
        <button
          onClick={() => setShowForm(!showForm)}
          className={cn(
            'flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-all duration-200 border',
            showForm
              ? 'bg-secondary text-foreground border-border'
              : 'bg-primary/10 text-primary border-primary/20 hover:bg-primary/20'
          )}
        >
          <Plus className="h-3.5 w-3.5" />
          {showForm ? 'Cancel' : 'New Rule'}
        </button>
      </div>

      {/* Add Rule Form */}
      {showForm && (
        <div className="mb-4 p-4 rounded-lg border border-primary/20 bg-primary/5 space-y-3 animate-fade-in">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Rule Name</label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                placeholder="e.g., Low Battery Alert"
                className="w-full px-3 py-2 text-sm bg-background border border-border rounded-lg text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Metric</label>
              <select
                value={formData.metric}
                onChange={(e) => setFormData(prev => ({ ...prev, metric: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50"
              >
                {METRICS.map(m => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Condition</label>
              <select
                value={formData.condition}
                onChange={(e) => setFormData(prev => ({ ...prev, condition: e.target.value }))}
                className="w-full px-3 py-2 text-sm bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50"
              >
                {CONDITIONS.map(c => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Threshold</label>
              <input
                type="number"
                value={formData.threshold}
                onChange={(e) => setFormData(prev => ({ ...prev, threshold: Number(e.target.value) }))}
                className="w-full px-3 py-2 text-sm bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-1">Severity</label>
              <select
                value={formData.severity}
                onChange={(e) => setFormData(prev => ({ ...prev, severity: e.target.value as 'info' | 'warning' | 'critical' }))}
                className="w-full px-3 py-2 text-sm bg-background border border-border rounded-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/50"
              >
                <option value="info">Info</option>
                <option value="warning">Warning</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              onClick={handleAddRule}
              disabled={!formData.name.trim()}
              className="flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-primary text-white rounded-lg hover:bg-primary/90 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Rule
            </button>
          </div>
        </div>
      )}

      {/* Rules List */}
      {rules.length === 0 ? (
        <div className="text-center py-8 text-muted-foreground">
          <Sliders className="h-8 w-8 mx-auto mb-2 opacity-40" />
          <p className="text-sm">No custom alert rules configured</p>
          <p className="text-xs mt-1">Create rules to get notified when metrics cross thresholds</p>
        </div>
      ) : (
        <div className="space-y-2">
          {rules.map((rule) => {
            const config = SEVERITY_CONFIG[rule.severity]
            const SeverityIcon = config.icon
            return (
              <div
                key={rule.id}
                className={cn(
                  'flex items-center gap-3 p-3 rounded-lg border transition-all duration-200',
                  rule.enabled ? config.border : 'border-border',
                  rule.enabled ? config.bg : 'bg-secondary/20 opacity-60'
                )}
              >
                <SeverityIcon className={cn('h-4.5 w-4.5 shrink-0', rule.enabled ? config.iconColor : 'text-muted-foreground')} />

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-foreground truncate">{rule.name}</span>
                    <span className={cn('px-1.5 py-0.5 text-[10px] font-medium rounded border', config.badge)}>
                      {rule.severity}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {formatMetric(rule.metric)} {formatCondition(rule.condition)} {rule.threshold}
                  </p>
                  <div className="flex items-center gap-1 mt-0.5">
                    <Clock className="h-3 w-3 text-muted-foreground/50" />
                    <span className="text-[10px] text-muted-foreground/70">
                      Last triggered: {formatTimestamp(rule.lastTriggered)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => handleToggle(rule.id)}
                    className="p-1 rounded-md hover:bg-secondary/50 transition-colors"
                    title={rule.enabled ? 'Disable rule' : 'Enable rule'}
                  >
                    {rule.enabled ? (
                      <ToggleRight className="h-5 w-5 text-primary" />
                    ) : (
                      <ToggleLeft className="h-5 w-5 text-muted-foreground" />
                    )}
                  </button>
                  <button
                    onClick={() => handleDelete(rule.id)}
                    className="p-1 rounded-md hover:bg-destructive/10 transition-colors"
                    title="Delete rule"
                  >
                    <Trash2 className="h-4 w-4 text-muted-foreground hover:text-destructive transition-colors" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
