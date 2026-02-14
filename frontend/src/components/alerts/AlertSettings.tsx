import { useState, useEffect, useCallback } from 'react'
import { cn } from '@/lib/utils'
import { showToast } from '@/components/common/Toast'
import {
  Bell,
  Volume2,
  Mail,
  Filter,
  Moon,
  Save,
  RotateCcw,
} from 'lucide-react'

const STORAGE_KEY = 'roboops_alert_settings'

export interface AlertSettingsData {
  browserNotifications: boolean
  soundAlerts: boolean
  emailNotifications: boolean
  alertThreshold: 'all' | 'warning_critical' | 'critical_only'
  dndStart: string
  dndEnd: string
  dndEnabled: boolean
}

const DEFAULT_SETTINGS: AlertSettingsData = {
  browserNotifications: true,
  soundAlerts: true,
  emailNotifications: false,
  alertThreshold: 'all',
  dndStart: '22:00',
  dndEnd: '07:00',
  dndEnabled: false,
}

function loadSettings(): AlertSettingsData {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(stored) }
    }
  } catch {
    // Ignore parse errors
  }
  return { ...DEFAULT_SETTINGS }
}

function saveSettings(settings: AlertSettingsData) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
}

/** Exported utility so other components can read alert settings */
export function getAlertSettings(): AlertSettingsData {
  return loadSettings()
}

interface ToggleRowProps {
  icon: typeof Bell
  label: string
  description: string
  enabled: boolean
  onToggle: () => void
  disabled?: boolean
  disabledLabel?: string
}

function ToggleRow({ icon: Icon, label, description, enabled, onToggle, disabled, disabledLabel }: ToggleRowProps) {
  return (
    <div className={cn(
      'flex items-center justify-between py-4 border-b border-border last:border-0',
      disabled && 'opacity-60'
    )}>
      <div className="flex items-start gap-3">
        <Icon className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
        <div>
          <div className="flex items-center gap-2">
            <p className="text-sm font-medium text-foreground">{label}</p>
            {disabledLabel && (
              <span className="text-[10px] font-medium text-muted-foreground bg-secondary px-1.5 py-0.5 rounded">
                {disabledLabel}
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
        </div>
      </div>
      <button
        onClick={onToggle}
        disabled={disabled}
        className={cn(
          'relative inline-flex h-6 w-11 items-center rounded-full transition-all duration-300 shrink-0 ml-4',
          enabled ? 'bg-primary shadow-sm shadow-primary/30' : 'bg-secondary',
          disabled && 'cursor-not-allowed'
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

interface AlertSettingsProps {
  className?: string
}

export default function AlertSettings({ className }: AlertSettingsProps) {
  const [settings, setSettings] = useState<AlertSettingsData>(loadSettings)
  const [hasChanges, setHasChanges] = useState(false)

  // Track changes against saved version
  useEffect(() => {
    const saved = loadSettings()
    const changed = JSON.stringify(settings) !== JSON.stringify(saved)
    setHasChanges(changed)
  }, [settings])

  const updateSetting = useCallback(<K extends keyof AlertSettingsData>(key: K, value: AlertSettingsData[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }))
  }, [])

  const toggleSetting = useCallback((key: keyof AlertSettingsData) => {
    setSettings((prev) => ({ ...prev, [key]: !prev[key] }))
  }, [])

  const handleSave = () => {
    // Request browser notification permission if enabled
    if (settings.browserNotifications && 'Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission()
    }

    saveSettings(settings)
    setHasChanges(false)
    showToast('success', 'Alert settings saved')
  }

  const handleReset = () => {
    setSettings({ ...DEFAULT_SETTINGS })
    saveSettings(DEFAULT_SETTINGS)
    setHasChanges(false)
    showToast('info', 'Alert settings reset to defaults')
  }

  return (
    <div className={cn('bg-card border border-border rounded-lg', className)}>
      <div className="px-6 py-4 border-b border-border">
        <h2 className="text-lg font-semibold text-foreground flex items-center gap-2">
          <Bell className="h-5 w-5 text-primary" />
          Alert Settings
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          Configure how and when you receive alert notifications
        </p>
      </div>

      <div className="px-6">
        {/* Toggle: Browser Notifications */}
        <ToggleRow
          icon={Bell}
          label="Browser Notifications"
          description="Show desktop push notifications for fleet alerts"
          enabled={settings.browserNotifications}
          onToggle={() => toggleSetting('browserNotifications')}
        />

        {/* Toggle: Sound Alerts */}
        <ToggleRow
          icon={Volume2}
          label="Sound Alerts"
          description="Play an audible alert for critical severity events"
          enabled={settings.soundAlerts}
          onToggle={() => toggleSetting('soundAlerts')}
        />

        {/* Toggle: Email Notifications (disabled - coming soon) */}
        <ToggleRow
          icon={Mail}
          label="Email Notifications"
          description="Receive email digests for important alerts"
          enabled={settings.emailNotifications}
          onToggle={() => {}}
          disabled
          disabledLabel="Coming Soon"
        />
      </div>

      {/* Select: Alert Threshold */}
      <div className="px-6 py-4 border-t border-border">
        <div className="flex items-start gap-3">
          <Filter className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
          <div className="flex-1">
            <p className="text-sm font-medium text-foreground">Alert Threshold</p>
            <p className="text-xs text-muted-foreground mt-0.5 mb-2">
              Choose which severity levels trigger notifications
            </p>
            <select
              value={settings.alertThreshold}
              onChange={(e) => updateSetting('alertThreshold', e.target.value as AlertSettingsData['alertThreshold'])}
              className="w-full h-9 rounded-lg border border-border bg-secondary text-sm text-foreground px-3 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 transition-all"
            >
              <option value="all">All alerts (Info + Warning + Critical)</option>
              <option value="warning_critical">Warning + Critical only</option>
              <option value="critical_only">Critical only</option>
            </select>
          </div>
        </div>
      </div>

      {/* Select: Do Not Disturb */}
      <div className="px-6 py-4 border-t border-border">
        <div className="flex items-start gap-3">
          <Moon className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
          <div className="flex-1">
            <div className="flex items-center justify-between mb-2">
              <div>
                <p className="text-sm font-medium text-foreground">Do Not Disturb</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Silence notifications during specific hours
                </p>
              </div>
              <button
                onClick={() => toggleSetting('dndEnabled')}
                className={cn(
                  'relative inline-flex h-6 w-11 items-center rounded-full transition-all duration-300 shrink-0',
                  settings.dndEnabled ? 'bg-primary shadow-sm shadow-primary/30' : 'bg-secondary'
                )}
              >
                <span
                  className={cn(
                    'inline-block h-4 w-4 transform rounded-full bg-white transition-all duration-300',
                    settings.dndEnabled ? 'translate-x-6' : 'translate-x-1'
                  )}
                />
              </button>
            </div>
            {settings.dndEnabled && (
              <div className="flex items-center gap-3 mt-3 animate-fade-in">
                <div className="flex-1">
                  <label className="text-xs text-muted-foreground block mb-1">From</label>
                  <input
                    type="time"
                    value={settings.dndStart}
                    onChange={(e) => updateSetting('dndStart', e.target.value)}
                    className="w-full h-9 rounded-lg border border-border bg-secondary text-sm text-foreground px-3 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 transition-all"
                  />
                </div>
                <div className="flex-1">
                  <label className="text-xs text-muted-foreground block mb-1">To</label>
                  <input
                    type="time"
                    value={settings.dndEnd}
                    onChange={(e) => updateSetting('dndEnd', e.target.value)}
                    className="w-full h-9 rounded-lg border border-border bg-secondary text-sm text-foreground px-3 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/30 transition-all"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="px-6 py-4 border-t border-border flex items-center justify-between">
        <button
          onClick={handleReset}
          className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-all duration-200"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset to Defaults
        </button>
        <button
          onClick={handleSave}
          disabled={!hasChanges}
          className={cn(
            'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200',
            hasChanges
              ? 'bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm shadow-primary/20'
              : 'bg-secondary text-muted-foreground cursor-not-allowed'
          )}
        >
          <Save className="h-3.5 w-3.5" />
          Save Settings
        </button>
      </div>
    </div>
  )
}
