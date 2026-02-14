import { useState, useEffect, useCallback } from 'react'
import {
  Settings as SettingsIcon,
  Bell,
  Shield,
  Palette,
  Database,
  Wifi,
  Activity,
  RefreshCw,
  Server,
  Cpu,
  Clock,
  Zap,
  Bot,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { showToast } from '@/components/common/Toast'
import AlertSettings from '@/components/alerts/AlertSettings'
import MaintenanceScheduler from '@/components/robots/MaintenanceScheduler'
import AuditTrail from '@/components/common/AuditTrail'
import PermissionsMatrix from '@/components/settings/PermissionsMatrix'
import WebhookManager from '@/components/settings/WebhookManager'
import GeofenceManager from '@/components/dashboard/GeofenceManager'
import SpeedZoneManager from '@/components/settings/SpeedZoneManager'
import api from '@/services/api'
import {
  isNotificationSupported,
  getNotificationPermission,
  requestNotificationPermission,
  getNotificationPreference,
  setNotificationPreference,
} from '@/services/notifications'

const SETTINGS_STORAGE_KEY = 'roboops_general_settings'

interface SettingToggleProps {
  label: string
  description: string
  enabled: boolean
  onToggle: () => void
  disabled?: boolean
  statusHint?: string
}

function SettingToggle({ label, description, enabled, onToggle, disabled, statusHint }: SettingToggleProps) {
  return (
    <div className="flex items-center justify-between py-4 border-b border-border last:border-0">
      <div>
        <p className="text-sm font-medium text-foreground">{label}</p>
        <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
        {statusHint && (
          <p className="text-xs text-yellow-500 mt-0.5">{statusHint}</p>
        )}
      </div>
      <button
        onClick={onToggle}
        disabled={disabled}
        className={cn(
          'relative inline-flex h-6 w-11 items-center rounded-full transition-all duration-300',
          enabled ? 'bg-primary shadow-sm shadow-primary/30' : 'bg-secondary',
          disabled && 'opacity-50 cursor-not-allowed'
        )}
      >
        <span
          className={cn(
            'inline-block h-4 w-4 transform rounded-full bg-white transition-all duration-300',
            enabled ? 'translate-x-6' : 'translate-x-1'
          )}
        />
      </button>
    </div>
  )
}

// ---- Types for health metrics ----

interface HealthMetrics {
  timestamp: string
  uptime: number
  serverStartedAt: string
  memoryUsage: {
    rss: number
    heapTotal: number
    heapUsed: number
    external: number
    heapUsagePercent: number
  }
  avgResponseTime: number
  wsConnectionsCount: number
  simulationStatus: {
    running: boolean
    paused: boolean
    tickCount: number
    startedAt: string
  }
  geminiStatus: 'available' | 'mock'
  totalRobots: number
  activeRobots: number
  activeTasks: number
  totalTasks: number
  alertsCount: number
  unacknowledgedAlerts: number
  criticalAlerts: number
  nodeVersion: string
  healthScore: number
}

// ---- Helper to format uptime ----

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400)
  const hours = Math.floor((seconds % 86400) / 3600)
  const mins = Math.floor((seconds % 3600) / 60)
  const secs = Math.floor(seconds % 60)

  if (days > 0) return `${days}d ${hours}h ${mins}m`
  if (hours > 0) return `${hours}h ${mins}m ${secs}s`
  if (mins > 0) return `${mins}m ${secs}s`
  return `${secs}s`
}

// ---- Response time color ----

function responseTimeColor(ms: number): string {
  if (ms < 100) return 'text-green-400'
  if (ms < 500) return 'text-yellow-400'
  return 'text-red-400'
}

function responseTimeBg(ms: number): string {
  if (ms < 100) return 'bg-green-400'
  if (ms < 500) return 'bg-yellow-400'
  return 'bg-red-400'
}

function healthScoreColor(score: number): string {
  if (score >= 80) return 'text-green-400'
  if (score >= 60) return 'text-yellow-400'
  if (score >= 40) return 'text-orange-400'
  return 'text-red-400'
}

function healthScoreBorder(score: number): string {
  if (score >= 80) return 'border-green-400/30'
  if (score >= 60) return 'border-yellow-400/30'
  if (score >= 40) return 'border-orange-400/30'
  return 'border-red-400/30'
}

// ---- System Health Section Component ----

function SystemHealthSection() {
  const [health, setHealth] = useState<HealthMetrics | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [lastFetch, setLastFetch] = useState<Date | null>(null)

  const fetchHealth = useCallback(async () => {
    try {
      setError(null)
      const res = await api.get('/health/detailed')
      if (res.data?.success && res.data?.data) {
        setHealth(res.data.data)
        setLastFetch(new Date())
      }
    } catch (err) {
      setError('Failed to fetch health metrics')
    } finally {
      setLoading(false)
    }
  }, [])

  // Initial fetch + auto-refresh every 10 seconds
  useEffect(() => {
    fetchHealth()
    const interval = setInterval(fetchHealth, 10_000)
    return () => clearInterval(interval)
  }, [fetchHealth])

  if (loading && !health) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2 mb-4">
          <Activity className="h-5 w-5 text-primary" />
          System Health
        </h2>
        <div className="flex items-center justify-center py-8">
          <RefreshCw className="h-5 w-5 animate-spin text-muted-foreground" />
          <span className="ml-2 text-sm text-muted-foreground">Loading health metrics...</span>
        </div>
      </div>
    )
  }

  if (error && !health) {
    return (
      <div className="bg-card border border-border rounded-lg p-6">
        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2 mb-4">
          <Activity className="h-5 w-5 text-primary" />
          System Health
        </h2>
        <div className="text-center py-8">
          <p className="text-sm text-red-400">{error}</p>
          <button
            onClick={fetchHealth}
            className="mt-3 text-xs text-primary hover:underline"
          >
            Retry
          </button>
        </div>
      </div>
    )
  }

  if (!health) return null

  return (
    <div className="bg-card border border-border rounded-lg p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
          <Activity className="h-5 w-5 text-primary" />
          System Health
        </h2>
        <div className="flex items-center gap-3">
          {lastFetch && (
            <span className="text-xs text-muted-foreground">
              Updated {lastFetch.toLocaleTimeString()}
            </span>
          )}
          <button
            onClick={fetchHealth}
            className="flex items-center gap-1.5 text-xs text-primary hover:text-primary/80 transition-colors bg-primary/10 px-3 py-1.5 rounded-md"
          >
            <RefreshCw className="h-3 w-3" />
            Refresh
          </button>
        </div>
      </div>

      {/* Health Score - Hero */}
      <div className={cn(
        'flex items-center justify-center mb-6 py-5 rounded-lg border bg-card/50',
        healthScoreBorder(health.healthScore)
      )}>
        <div className="text-center">
          <p className={cn('text-5xl font-bold tabular-nums', healthScoreColor(health.healthScore))}>
            {health.healthScore}
          </p>
          <p className="text-xs text-muted-foreground mt-1">Overall Health Score</p>
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">

        {/* Server Uptime */}
        <div className="bg-background/50 border border-border rounded-lg p-4">
          <div className="flex items-center gap-2 mb-2">
            <Clock className="h-4 w-4 text-blue-400" />
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Server Uptime</span>
          </div>
          <p className="text-lg font-semibold text-foreground font-mono">
            {formatUptime(health.uptime)}
          </p>
        </div>

        {/* Memory Usage */}
        <div className="bg-background/50 border border-border rounded-lg p-4">
          <div className="flex items-center gap-2 mb-2">
            <Cpu className="h-4 w-4 text-purple-400" />
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Memory Usage</span>
          </div>
          <p className="text-lg font-semibold text-foreground font-mono">
            {health.memoryUsage.heapUsed} <span className="text-xs text-muted-foreground font-sans">/ {health.memoryUsage.heapTotal} MB</span>
          </p>
          <div className="mt-2 w-full bg-secondary rounded-full h-2 overflow-hidden">
            <div
              className={cn(
                'h-full rounded-full transition-all duration-500',
                health.memoryUsage.heapUsagePercent < 60
                  ? 'bg-green-400'
                  : health.memoryUsage.heapUsagePercent < 80
                  ? 'bg-yellow-400'
                  : 'bg-red-400'
              )}
              style={{ width: `${Math.min(100, health.memoryUsage.heapUsagePercent)}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground mt-1">{health.memoryUsage.heapUsagePercent}% used</p>
        </div>

        {/* Avg API Response Time */}
        <div className="bg-background/50 border border-border rounded-lg p-4">
          <div className="flex items-center gap-2 mb-2">
            <Zap className="h-4 w-4 text-yellow-400" />
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Avg Response Time</span>
          </div>
          <div className="flex items-center gap-2">
            <p className={cn('text-lg font-semibold font-mono', responseTimeColor(health.avgResponseTime))}>
              {health.avgResponseTime} <span className="text-xs text-muted-foreground font-sans">ms</span>
            </p>
            <span className={cn('h-2.5 w-2.5 rounded-full', responseTimeBg(health.avgResponseTime))} />
          </div>
        </div>

        {/* WebSocket Status */}
        <div className="bg-background/50 border border-border rounded-lg p-4">
          <div className="flex items-center gap-2 mb-2">
            <Wifi className="h-4 w-4 text-cyan-400" />
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">WebSocket</span>
          </div>
          <div className="flex items-center gap-2">
            <span className={cn(
              'h-2.5 w-2.5 rounded-full',
              health.wsConnectionsCount > 0 ? 'bg-green-400 animate-pulse' : 'bg-red-400'
            )} />
            <p className="text-lg font-semibold text-foreground">
              {health.wsConnectionsCount > 0 ? 'Connected' : 'Disconnected'}
            </p>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {health.wsConnectionsCount} active connection{health.wsConnectionsCount !== 1 ? 's' : ''}
          </p>
        </div>

        {/* Simulation Status */}
        <div className="bg-background/50 border border-border rounded-lg p-4">
          <div className="flex items-center gap-2 mb-2">
            <Server className="h-4 w-4 text-emerald-400" />
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Simulation</span>
          </div>
          <div className="flex items-center gap-2">
            <span className={cn(
              'h-2.5 w-2.5 rounded-full',
              health.simulationStatus.running
                ? health.simulationStatus.paused
                  ? 'bg-yellow-400'
                  : 'bg-green-400 animate-pulse'
                : 'bg-red-400'
            )} />
            <p className="text-lg font-semibold text-foreground">
              {health.simulationStatus.running
                ? health.simulationStatus.paused
                  ? 'Paused'
                  : 'Running'
                : 'Stopped'}
            </p>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Tick #{health.simulationStatus.tickCount.toLocaleString()}
          </p>
        </div>

        {/* AI Mode */}
        <div className="bg-background/50 border border-border rounded-lg p-4">
          <div className="flex items-center gap-2 mb-2">
            <Bot className="h-4 w-4 text-orange-400" />
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">AI Mode</span>
          </div>
          <div className="flex items-center gap-2">
            <span className={cn(
              'h-2.5 w-2.5 rounded-full',
              health.geminiStatus === 'available' ? 'bg-green-400' : 'bg-yellow-400'
            )} />
            <p className="text-lg font-semibold text-foreground">
              {health.geminiStatus === 'available' ? 'Gemini' : 'Mock'}
            </p>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {health.geminiStatus === 'available' ? 'Live Gemini API connected' : 'Using mock AI responses'}
          </p>
        </div>

        {/* Fleet Summary */}
        <div className="bg-background/50 border border-border rounded-lg p-4">
          <div className="flex items-center gap-2 mb-2">
            <Bot className="h-4 w-4 text-blue-400" />
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Fleet</span>
          </div>
          <p className="text-lg font-semibold text-foreground font-mono">
            {health.activeRobots} <span className="text-xs text-muted-foreground font-sans">/ {health.totalRobots} active</span>
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            {health.activeTasks} active tasks, {health.totalTasks} total
          </p>
        </div>

        {/* Alerts Summary */}
        <div className="bg-background/50 border border-border rounded-lg p-4">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle className="h-4 w-4 text-red-400" />
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Alerts</span>
          </div>
          <p className="text-lg font-semibold text-foreground font-mono">
            {health.unacknowledgedAlerts} <span className="text-xs text-muted-foreground font-sans">unacknowledged</span>
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            {health.criticalAlerts > 0 && (
              <span className="text-red-400 font-medium">{health.criticalAlerts} critical</span>
            )}
            {health.criticalAlerts > 0 && ' | '}
            {health.alertsCount} total
          </p>
        </div>

        {/* Node.js Version */}
        <div className="bg-background/50 border border-border rounded-lg p-4">
          <div className="flex items-center gap-2 mb-2">
            <Server className="h-4 w-4 text-green-400" />
            <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Node.js</span>
          </div>
          <p className="text-lg font-semibold text-foreground font-mono">
            {health.nodeVersion}
          </p>
        </div>
      </div>
    </div>
  )
}

// ---- Main Settings Component ----

const defaultGeneralSettings = {
  browserNotifications: true,
  emailAlerts: false,
  soundAlerts: true,
  criticalOnly: false,
  autoAssign: true,
  darkMode: true,
  realTimeUpdates: true,
  showOfflineRobots: true,
}

function loadGeneralSettings(): typeof defaultGeneralSettings {
  try {
    const stored = localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (stored) {
      return { ...defaultGeneralSettings, ...JSON.parse(stored) }
    }
  } catch {
    // Ignore parse errors
  }
  return { ...defaultGeneralSettings }
}

export default function Settings() {
  const [settings, setSettings] = useState(loadGeneralSettings)
  const [notificationStatusHint, setNotificationStatusHint] = useState<string>('')

  // On mount, sync the browserNotifications toggle with actual permission/preference state
  useEffect(() => {
    if (!isNotificationSupported()) {
      setNotificationStatusHint('Browser does not support notifications')
      setSettings((prev) => ({ ...prev, browserNotifications: false }))
      return
    }

    const permission = getNotificationPermission()
    const preference = getNotificationPreference()

    if (permission === 'denied') {
      setNotificationStatusHint('Notifications blocked by browser. Update browser settings to enable.')
      setSettings((prev) => ({ ...prev, browserNotifications: false }))
    } else if (permission === 'granted' && preference) {
      setSettings((prev) => ({ ...prev, browserNotifications: true }))
      setNotificationStatusHint('')
    } else {
      setSettings((prev) => ({ ...prev, browserNotifications: false }))
      setNotificationStatusHint('')
    }
  }, [])

  // Persist to localStorage whenever settings change
  useEffect(() => {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
  }, [settings])

  const handleToggleNotifications = useCallback(async () => {
    if (!isNotificationSupported()) return

    const currentlyEnabled = settings.browserNotifications

    if (currentlyEnabled) {
      // Turning OFF
      setNotificationPreference(false)
      setSettings((prev) => ({ ...prev, browserNotifications: false }))
      setNotificationStatusHint('')
      showToast('success', 'Browser Notifications disabled')
    } else {
      // Turning ON - request permission
      const granted = await requestNotificationPermission()
      if (granted) {
        setNotificationPreference(true)
        setSettings((prev) => ({ ...prev, browserNotifications: true }))
        setNotificationStatusHint('')
        showToast('success', 'Browser Notifications enabled')
      } else {
        setNotificationStatusHint('Permission denied. Allow notifications in browser settings.')
        setSettings((prev) => ({ ...prev, browserNotifications: false }))
        showToast('error', 'Notification permission denied by browser')
      }
    }
  }, [settings.browserNotifications])

  function toggle(key: keyof typeof settings) {
    // Browser notifications have special async handling
    if (key === 'browserNotifications') {
      handleToggleNotifications()
      return
    }

    setSettings((prev) => {
      const next = { ...prev, [key]: !prev[key] }
      showToast('success', `${key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())} ${next[key] ? 'enabled' : 'disabled'}`)
      return next
    })
  }

  const sections = [
    {
      title: 'Notifications',
      icon: Bell,
      settings: [
        { key: 'browserNotifications' as const, label: 'Browser Notifications', description: 'Show desktop notifications for alerts' },
        { key: 'emailAlerts' as const, label: 'Email Alerts', description: 'Send email for critical alerts only' },
        { key: 'soundAlerts' as const, label: 'Sound Alerts', description: 'Play sound on new critical alerts' },
        { key: 'criticalOnly' as const, label: 'Critical Only', description: 'Only show critical severity alerts' },
      ],
    },
    {
      title: 'Fleet Management',
      icon: Shield,
      settings: [
        { key: 'autoAssign' as const, label: 'Auto-Assign Tasks', description: 'Automatically assign tasks to optimal robot' },
        { key: 'showOfflineRobots' as const, label: 'Show Offline Robots', description: 'Display offline robots in dashboard' },
      ],
    },
    {
      title: 'Display',
      icon: Palette,
      settings: [
        { key: 'darkMode' as const, label: 'Dark Mode', description: 'Use dark theme throughout the application' },
        { key: 'realTimeUpdates' as const, label: 'Real-Time Updates', description: 'Enable live data streaming via WebSocket' },
      ],
    },
  ]

  return (
    <div className="space-y-6 max-w-3xl animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
          <SettingsIcon className="h-6 w-6" />
          Settings
        </h1>
        <p className="mt-1 text-muted-foreground">
          Application and fleet configuration
        </p>
      </div>

      {/* System Health Dashboard */}
      <SystemHealthSection />

      {/* Maintenance Schedule */}
      <MaintenanceScheduler />

      {/* Alert Settings (with localStorage persistence) */}
      <AlertSettings />

      {sections.map((section) => (
        <div key={section.title}>
          <div className="bg-card border border-border rounded-lg p-6">
            <h2 className="text-lg font-semibold text-foreground flex items-center gap-2 mb-4">
              <section.icon className="h-5 w-5 text-primary" />
              {section.title}
            </h2>
            <div>
              {section.settings.map((s) => (
                <SettingToggle
                  key={s.key}
                  label={s.label}
                  description={s.description}
                  enabled={settings[s.key]}
                  onToggle={() => toggle(s.key)}
                  disabled={s.key === 'browserNotifications' && !isNotificationSupported()}
                  statusHint={s.key === 'browserNotifications' ? notificationStatusHint : undefined}
                />
              ))}
              {section.title === 'Display' && (
                <div className="flex items-center justify-between py-4 border-t border-border">
                  <div>
                    <p className="text-sm font-medium text-foreground">Onboarding Tour</p>
                    <p className="text-xs text-muted-foreground mt-0.5">Restart the guided walkthrough of key features</p>
                  </div>
                  <button
                    onClick={() => {
                      localStorage.removeItem('roboops_tour_completed')
                      window.dispatchEvent(new Event('roboops_restart_tour'))
                      showToast('info', 'Onboarding tour restarted')
                    }}
                    className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium bg-primary/10 text-primary hover:bg-primary/20 transition-colors border border-primary/20"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Restart Tour
                  </button>
                </div>
              )}
            </div>
          </div>
          {section.title === 'Notifications' && <div className="mt-6"><WebhookManager /></div>}
          {section.title === 'Fleet Management' && <div className="mt-6"><PermissionsMatrix /></div>}
          {section.title === 'Fleet Management' && <div className="mt-6"><GeofenceManager /></div>}
          {section.title === 'Fleet Management' && <div className="mt-6"><SpeedZoneManager /></div>}
        </div>
      ))}

      <div className="bg-card border border-border rounded-lg p-6">
        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2 mb-4">
          <Database className="h-5 w-5 text-primary" />
          System Info
        </h2>
        <div className="space-y-3 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Version</span>
            <span className="text-foreground font-mono">1.0.0</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">API Status</span>
            <span className="text-success flex items-center gap-1">
              <Wifi className="h-3 w-3" /> Connected
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">WebSocket</span>
            <span className="text-success flex items-center gap-1">
              <Wifi className="h-3 w-3" /> Active
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Last Data Sync</span>
            <span className="text-foreground font-mono">Just now</span>
          </div>
        </div>
      </div>

      {/* Audit Trail */}
      <AuditTrail />
    </div>
  )
}
