// ── Browser Notification Service ─────────────────────────────────────────

const NOTIFICATION_PREF_KEY = 'roboops_notifications_enabled'

/**
 * Check if browser notifications are supported.
 */
export function isNotificationSupported(): boolean {
  return 'Notification' in window
}

/**
 * Get the current notification permission state.
 * Returns 'granted', 'denied', or 'default'.
 */
export function getNotificationPermission(): NotificationPermission {
  if (!isNotificationSupported()) return 'denied'
  return Notification.permission
}

/**
 * Request browser notification permission from the user.
 * Returns true if permission was granted, false otherwise.
 */
export async function requestNotificationPermission(): Promise<boolean> {
  if (!isNotificationSupported()) return false

  // Already granted
  if (Notification.permission === 'granted') {
    setNotificationPreference(true)
    return true
  }

  // Already denied at browser level - can't re-ask
  if (Notification.permission === 'denied') {
    return false
  }

  // Ask the user
  const result = await Notification.requestPermission()
  const granted = result === 'granted'
  setNotificationPreference(granted)
  return granted
}

/**
 * Check whether the user has opted in to notifications via their settings preference.
 */
export function getNotificationPreference(): boolean {
  try {
    const stored = localStorage.getItem(NOTIFICATION_PREF_KEY)
    if (stored === null) return false
    return JSON.parse(stored) === true
  } catch {
    return false
  }
}

/**
 * Save the user's notification preference to localStorage.
 */
export function setNotificationPreference(enabled: boolean): void {
  localStorage.setItem(NOTIFICATION_PREF_KEY, JSON.stringify(enabled))
}

/**
 * Show a browser notification.
 * Only shows if browser supports notifications, permission is granted,
 * and the user preference is enabled.
 *
 * @param title   - The notification title
 * @param options - Standard NotificationOptions (body, icon, tag, etc.)
 * @returns The Notification instance, or null if not shown
 */
export function showNotification(
  title: string,
  options?: NotificationOptions
): Notification | null {
  if (!isNotificationSupported()) return null
  if (Notification.permission !== 'granted') return null
  if (!getNotificationPreference()) return null

  const notification = new Notification(title, {
    icon: '/roboops-icon.png',
    badge: '/roboops-icon.png',
    ...options,
  })

  // Auto-close after 8 seconds
  setTimeout(() => {
    notification.close()
  }, 8000)

  return notification
}

/**
 * Convenience function to show a critical alert notification.
 * Formats the alert data into a browser notification.
 */
export function showAlertNotification(alert: {
  severity: string
  message: string
  robotId?: string | null
}): Notification | null {
  const severityLabels: Record<string, string> = {
    critical: 'CRITICAL',
    warning: 'WARNING',
    info: 'INFO',
  }

  const severityLabel = severityLabels[alert.severity] || alert.severity.toUpperCase()
  const title = `RoboOps - ${severityLabel} Alert`

  const body = alert.robotId
    ? `[Robot ${alert.robotId}] ${alert.message}`
    : alert.message

  return showNotification(title, {
    body,
    tag: `roboops-alert-${Date.now()}`,
    requireInteraction: alert.severity === 'critical',
  })
}
