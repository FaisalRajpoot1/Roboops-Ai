import { useEffect, useCallback, useRef, useMemo } from 'react'
import {
  X,
  Bell,
  BellOff,
  AlertTriangle,
  AlertCircle,
  Info,
  CheckCheck,
  Trash2,
  Bot,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAppSelector, useAppDispatch } from '@/store/hooks'
import { markAllRead, markRead, clearAlerts } from '@/store/slices/alertsSlice'
import type { Alert } from '@/store/slices/alertsSlice'

interface NotificationCenterProps {
  isOpen: boolean
  onClose: () => void
}

function getSeverityIcon(severity: Alert['severity']) {
  switch (severity) {
    case 'critical':
      return AlertCircle
    case 'warning':
      return AlertTriangle
    case 'info':
      return Info
  }
}

function getSeverityColor(severity: Alert['severity']) {
  switch (severity) {
    case 'critical':
      return 'text-red-400 bg-red-500/10 border-red-500/20'
    case 'warning':
      return 'text-orange-400 bg-orange-500/10 border-orange-500/20'
    case 'info':
      return 'text-blue-400 bg-blue-500/10 border-blue-500/20'
  }
}

function getSeverityIconColor(severity: Alert['severity']) {
  switch (severity) {
    case 'critical':
      return 'text-red-400'
    case 'warning':
      return 'text-orange-400'
    case 'info':
      return 'text-blue-400'
  }
}

function getTimeGroup(timestamp: string): string {
  const now = new Date()
  const alertDate = new Date(timestamp)
  const diffMs = now.getTime() - alertDate.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMs / 3600000)

  if (diffMins < 5) return 'Just now'

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const yesterday = new Date(today.getTime() - 86400000)

  if (alertDate >= today) return 'Earlier today'
  if (alertDate >= yesterday) return 'Yesterday'
  if (diffHours < 168) return `${Math.floor(diffHours / 24)} days ago`
  return 'Older'
}

function formatTimestamp(timestamp: string): string {
  const date = new Date(timestamp)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMins = Math.floor(diffMs / 60000)

  if (diffMins < 1) return 'Just now'
  if (diffMins < 60) return `${diffMins}m ago`

  const diffHours = Math.floor(diffMins / 60)
  if (diffHours < 24) return `${diffHours}h ago`

  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

interface GroupedAlerts {
  label: string
  alerts: Alert[]
}

function groupAlertsByTime(alerts: Alert[]): GroupedAlerts[] {
  const groups: Record<string, Alert[]> = {}
  const order: string[] = []

  for (const alert of alerts) {
    const group = getTimeGroup(alert.timestamp)
    if (!groups[group]) {
      groups[group] = []
      order.push(group)
    }
    groups[group].push(alert)
  }

  return order.map((label) => ({ label, alerts: groups[label] }))
}

export default function NotificationCenter({ isOpen, onClose }: NotificationCenterProps) {
  const dispatch = useAppDispatch()
  const alerts = useAppSelector((state) => state.alerts.alerts)
  const unreadCount = useAppSelector((state) => state.alerts.unreadCount)
  const robots = useAppSelector((state) => state.robots.robots)
  const panelRef = useRef<HTMLDivElement>(null)

  const robotNameMap = useMemo(() => {
    const map: Record<string, string> = {}
    for (const r of robots) {
      map[r.id] = r.name
    }
    return map
  }, [robots])

  const grouped = useMemo(() => groupAlertsByTime(alerts), [alerts])

  const handleEscape = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    },
    [onClose]
  )

  useEffect(() => {
    if (isOpen) {
      document.addEventListener('keydown', handleEscape)
      return () => document.removeEventListener('keydown', handleEscape)
    }
  }, [isOpen, handleEscape])

  const handleBackdropClick = useCallback(
    (e: React.MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onClose()
      }
    },
    [onClose]
  )

  const handleMarkAllRead = useCallback(() => {
    dispatch(markAllRead())
  }, [dispatch])

  const handleClearAll = useCallback(() => {
    dispatch(clearAlerts())
  }, [dispatch])

  const handleMarkRead = useCallback(
    (id: string) => {
      dispatch(markRead(id))
    },
    [dispatch]
  )

  return (
    <>
      {/* Backdrop */}
      <div
        className={cn(
          'fixed inset-0 z-40 bg-black/50 backdrop-blur-sm transition-opacity duration-300',
          isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        )}
        onClick={handleBackdropClick}
      />

      {/* Slide-out panel */}
      <div
        ref={panelRef}
        className={cn(
          'fixed top-0 right-0 z-50 h-full w-full max-w-md bg-card border-l border-border shadow-2xl',
          'flex flex-col transition-transform duration-300 ease-in-out',
          isOpen ? 'translate-x-0' : 'translate-x-full'
        )}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-primary" />
            <h2 className="text-lg font-semibold text-foreground">Notifications</h2>
            {unreadCount > 0 && (
              <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-destructive px-1.5 text-[10px] font-bold text-destructive-foreground">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Action bar */}
        {alerts.length > 0 && (
          <div className="flex items-center gap-2 border-b border-border px-4 py-2">
            <button
              onClick={handleMarkAllRead}
              className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground transition-colors"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all as read
            </button>
            <button
              onClick={handleClearAll}
              className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear all
            </button>
          </div>
        )}

        {/* Notifications list */}
        <div className="flex-1 overflow-y-auto">
          {alerts.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-center px-6">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-secondary">
                <BellOff className="h-8 w-8 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium text-foreground">No notifications</p>
              <p className="text-xs text-muted-foreground">
                You&apos;re all caught up! New alerts and events will appear here.
              </p>
            </div>
          ) : (
            <div className="py-2">
              {grouped.map((group) => (
                <div key={group.label}>
                  <div className="sticky top-0 bg-card/95 backdrop-blur-sm px-4 py-1.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {group.label}
                    </p>
                  </div>
                  {group.alerts.map((alert) => {
                    const Icon = getSeverityIcon(alert.severity)
                    const robotName = alert.robotId
                      ? robotNameMap[alert.robotId] ?? alert.robotId
                      : null

                    return (
                      <button
                        key={alert.id}
                        onClick={() => handleMarkRead(alert.id)}
                        className={cn(
                          'w-full text-left px-4 py-3 border-b border-border/50 hover:bg-secondary/50 transition-colors',
                          !alert.acknowledged && 'bg-primary/5'
                        )}
                      >
                        <div className="flex gap-3">
                          <div
                            className={cn(
                              'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border',
                              getSeverityColor(alert.severity)
                            )}
                          >
                            <Icon className={cn('h-4 w-4', getSeverityIconColor(alert.severity))} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <p
                                className={cn(
                                  'text-sm leading-tight',
                                  alert.acknowledged
                                    ? 'text-muted-foreground font-normal'
                                    : 'text-foreground font-medium'
                                )}
                              >
                                {alert.severity.charAt(0).toUpperCase() +
                                  alert.severity.slice(1)}{' '}
                                Alert
                              </p>
                              <span className="shrink-0 text-[10px] text-muted-foreground">
                                {formatTimestamp(alert.timestamp)}
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs text-muted-foreground line-clamp-2">
                              {alert.message}
                            </p>
                            {robotName && (
                              <div className="mt-1 flex items-center gap-1">
                                <Bot className="h-3 w-3 text-muted-foreground" />
                                <span className="text-[10px] text-muted-foreground font-medium">
                                  {robotName}
                                </span>
                              </div>
                            )}
                            {!alert.acknowledged && (
                              <div className="mt-1">
                                <span className="inline-block h-1.5 w-1.5 rounded-full bg-primary" />
                              </div>
                            )}
                          </div>
                        </div>
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  )
}
